/**
 * 泰玄小站 · 配额引擎
 *
 * 配额规则（每日按 user_id + action_type 计数，次日自动重置）：
 *   anonymous: ai=1,  chart=5   （未登录，按 IP 隔离，userId 形如 'ip:1.2.3.4'）
 *   free     : ai=3,  chart=8
 *   trial    : ai=10, chart=30
 *   pro      : ai=20, chart=60
 *
 * 全站不提供付费，pro/trial 只对历史存量账号生效；
 * QUOTA_UNLIMITED=1 可整体放开（仅本地开发）。
 *
 * 数据层：SQLite 持久化 + 内存 Map 缓存（性能 + 重启恢复）
 */
const { db, usingFallback } = require('../db');

const ROLE = Object.freeze({ FREE: 'free', TRIAL: 'trial', PRO: 'pro' });
const ACTION = Object.freeze({ AI: 'ai', CHART: 'chart' });

// 每日额度（AI 调用直接产生 DeepSeek 费用，必须设上限；无限会被人当免费接口刷）
// 需要临时放开时设环境变量 QUOTA_UNLIMITED=1（仅本地开发用）
const QUOTA_UNLIMITED = process.env.QUOTA_UNLIMITED === '1';
const INF = Infinity;
const QUOTA = QUOTA_UNLIMITED ? {
  [ROLE.FREE]:  { ai: INF, chart: INF },
  [ROLE.TRIAL]: { ai: INF, chart: INF },
  [ROLE.PRO]:   { ai: INF, chart: INF },
  anonymous:    { ai: INF, chart: INF },
} : {
  [ROLE.FREE]:  { ai: 3,  chart: 8 },
  [ROLE.TRIAL]: { ai: 10, chart: 30 },
  [ROLE.PRO]:   { ai: 20, chart: 60 },
  anonymous:    { ai: 1,  chart: 5 },
};

// 内存缓存：key = `${userId}:${actionType}:${dateKey}`
const cache = new Map();

function today() {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLimit(role, actionType) {
  const r = QUOTA[role] || QUOTA[ROLE.FREE];
  return r[actionType] !== undefined ? r[actionType] : 0;
}

/**
 * 获取当日已用次数（优先从缓存读）
 */
async function getUsage(userId, actionType) {
  if (!userId) return 0;
  const dateKey = today();
  const cacheKey = `${userId}:${actionType}:${dateKey}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  // SQLite 读取
  const row = await queryOne(
    'SELECT count FROM usage_records WHERE user_id = ? AND action_type = ? AND action_date = ?',
    [String(userId), actionType, dateKey]
  );
  const used = row ? (row.count || 0) : 0;
  cache.set(cacheKey, used);
  return used;
}

async function getRemaining(userId, role, actionType) {
  const limit = getLimit(role, actionType);
  if (limit === Infinity) return Infinity;
  const used = await getUsage(userId, actionType);
  return Math.max(0, limit - used);
}

/**
 * 检查 + 扣减配额
 * @param {string|number} userId
 * @param {string} role 'free' | 'trial' | 'pro' | 'anonymous'
 * @param {string} actionType 'ai' | 'chart'
 * @param {number} cost 本次消耗次数
 * @returns {Promise<{allowed:boolean, remaining:number, limit:number, message?:string}>}
 */
async function checkAndConsume(userId, role, actionType, cost = 1) {
  if (!userId) {
    return { allowed: false, remaining: 0, limit: 0, message: '未识别用户' };
  }
  const limit = getLimit(role, actionType);
  if (limit === Infinity) {
    return { allowed: true, remaining: Infinity, limit: Infinity };
  }
  const used = await incrementCount(userId, actionType, today(), cost);
  if (used > limit) {
    // 撤回本次扣减（避免越扣越多）
    await decrementCount(userId, actionType, today(), cost);
    const finalUsed = await getUsage(userId, actionType);
    return {
      allowed: false,
      remaining: Math.max(0, limit - finalUsed),
      limit,
      message: `今日${actionType === 'ai' ? 'AI 问答' : '排盘'}额度已用完（${finalUsed}/${limit}）`,
    };
  }
  return { allowed: true, remaining: limit - used, limit };
}

async function incrementCount(userId, actionType, dateKey, delta = 1) {
  // INSERT OR IGNORE + UPDATE 模式
  if (usingFallback) {
    return runFallback(userId, actionType, dateKey, delta, 'inc');
  }
  // better-sqlite3 同步 API
  const tx = db.transaction(() => {
    db.prepare(
      'INSERT OR IGNORE INTO usage_records(user_id, action_type, action_date, count) VALUES (?, ?, ?, 0)'
    ).run(String(userId), actionType, dateKey);
    db.prepare(
      'UPDATE usage_records SET count = count + ? WHERE user_id = ? AND action_type = ? AND action_date = ?'
    ).run(delta, String(userId), actionType, dateKey);
    const row = db.prepare(
      'SELECT count FROM usage_records WHERE user_id = ? AND action_type = ? AND action_date = ?'
    ).get(String(userId), actionType, dateKey);
    return row ? row.count : 0;
  });
  const newCount = tx();
  cache.set(`${userId}:${actionType}:${dateKey}`, newCount);
  return newCount;
}

async function decrementCount(userId, actionType, dateKey, delta = 1) {
  if (usingFallback) {
    return runFallback(userId, actionType, dateKey, delta, 'dec');
  }
  const newCount = (() => {
    db.prepare(
      'UPDATE usage_records SET count = MAX(0, count - ?) WHERE user_id = ? AND action_type = ? AND action_date = ?'
    ).run(delta, String(userId), actionType, dateKey);
    const row = db.prepare(
      'SELECT count FROM usage_records WHERE user_id = ? AND action_type = ? AND action_date = ?'
    ).get(String(userId), actionType, dateKey);
    return row ? row.count : 0;
  })();
  cache.set(`${userId}:${actionType}:${dateKey}`, newCount);
  return newCount;
}

function runFallback(userId, actionType, dateKey, delta, mode) {
  return new Promise((resolve) => {
    db.serialize(() => {
      db.run(
        'INSERT OR IGNORE INTO usage_records(user_id, action_type, action_date, count) VALUES (?, ?, ?, 0)',
        [String(userId), actionType, dateKey],
        (e1) => {
          if (e1) return resolve(0);
          const sql = mode === 'inc'
            ? 'UPDATE usage_records SET count = count + ? WHERE user_id = ? AND action_type = ? AND action_date = ?'
            : 'UPDATE usage_records SET count = MAX(0, count - ?) WHERE user_id = ? AND action_type = ? AND action_date = ?';
          db.run(sql, [delta, String(userId), actionType, dateKey], (e2) => {
            if (e2) return resolve(0);
            db.get(
              'SELECT count FROM usage_records WHERE user_id = ? AND action_type = ? AND action_date = ?',
              [String(userId), actionType, dateKey],
              (e3, row) => {
                const c = row ? row.count : 0;
                cache.set(`${userId}:${actionType}:${dateKey}`, c);
                resolve(c);
              }
            );
          });
        }
      );
    });
  });
}

function queryOne(sql, params) {
  if (usingFallback) {
    return new Promise((resolve) => {
      db.get(sql, params, (err, row) => resolve(row || null));
    });
  }
  return Promise.resolve(db.prepare(sql).get(...params) || null);
}

module.exports = {
  QUOTA,
  ROLE,
  ACTION,
  getLimit,
  getUsage,
  getRemaining,
  checkAndConsume,
  incrementCount,
  today,
};
