/**
 * 万象 · 鉴权 + 配额中间件
 *
 * 导出：
 *   authOptional   - 解析 JWT（如有），不强制登录
 *   authRequired   - 必须登录，否则 4001
 *   quotaGuard(actionType, [cost]) - 配额守卫，配额不足返 4029
 */
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const roleEngine = require('./role-engine');
const quotaEngine = require('./quota-engine');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-prod';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/**
 * 统一响应
 */
function send(res, code, data, message, httpStatus) {
  // code → httpStatus 映射
  const map = {
    0: 200, 4001: 401, 4003: 403, 4029: 402, 4100: 404, 4220: 400, 5000: 500,
  };
  return res.status(httpStatus || map[code] || 200).json({ code, data, message });
}

/**
 * 可选鉴权：解析 JWT 写入 req.user，未登录/无效 token 不报错
 * 同步方式：better-sqlite3 直接查库；sqlite3 回退则跳过鉴权（仅适用于 Windows 开发环境）
 */
function authOptional(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string' || !auth.startsWith('Bearer ')) {
    return next();
  }
  const token = auth.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const SAFE_COLS = 'id, phone, email, nickname, role, trial_ends_at, pro_ends_at, avatar_url, created_at';
    let row = null;
    if (typeof db.prepare === 'function') {
      row = db.prepare(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`).get(payload.userId);
    }
    // sqlite3 回退模式：跳过鉴权（Windows 开发限制，Linux 生产环境用 better-sqlite3 无此问题）
    if (row) {
      row.role = roleEngine.resolve(row);
      req.user = row;
      req.userId = row.id;
    }
  } catch (e) {
    // 静默失败：可选鉴权不抛错
  }
  next();
}

/**
 * 强制鉴权：必须登录，否则 4001
 */
function authRequired(req, res, next) {
  if (!req.user) {
    return send(res, 4001, null, '请先登录', 401);
  }
  next();
}

/**
 * 配额守卫中间件工厂
 * @param {string} actionType - 'ai' | 'chart'
 * @param {number} [cost=1]   - 本次消耗次数
 */
function quotaGuard(actionType, cost = 1) {
  return async (req, res, next) => {
    try {
      const user = req.user;
      // 匿名用户（未登录）以 IP 兜底为 'free' 角色
      let userId = user ? user.id : null;
      if (!userId) {
        // 匿名：分配一个基于 IP 的伪 userId（仅用于计数隔离）
        userId = `ip:${getClientIp(req)}`;
      }
      const role = user ? user.role : 'anonymous';
      const result = await quotaEngine.checkAndConsume(userId, role, actionType, cost);
      if (!result.allowed) {
        return send(res, 4029, {
          remaining: result.remaining,
          limit: result.limit,
          actionType,
        }, result.message || '今日额度已用完', 402);
      }
      // 写入本次剩余额度，便于前端展示
      res.setHeader('X-Quota-Remaining', String(result.remaining));
      next();
    } catch (e) {
      console.error('[quotaGuard]', e);
      // 配额系统异常时放行（避免阻塞），但记录
      next();
    }
  };
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

module.exports = {
  authOptional,
  authRequired,
  quotaGuard,
  send,
  JWT_SECRET,
  JWT_EXPIRES_IN,
  getClientIp,
};
