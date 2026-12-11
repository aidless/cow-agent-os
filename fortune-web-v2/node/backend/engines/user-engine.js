/**
 * 万象 · 用户引擎
 *
 * 能力：注册 / 登录 / 解析 Token / 通过 ID 查用户
 * 密码：bcryptjs cost=10 哈希
 * JWT  包含 {userId, role, iat, exp}
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, usingFallback } = require('../db');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('./auth-middleware');
const roleEngine = require('./role-engine');
const verifyCodeEngine = require('./verifycode-engine');

const BCRYPT_COST = 10;
const TRIAL_DAYS = 7;

const SAFE_USER_COLUMNS = 'id, phone, email, nickname, role, trial_ends_at, pro_ends_at, avatar_url, created_at';

/**
 * 规范化手机号（去空格、+86 前缀）
 */
function normalizePhone(p) {
  if (!p) return '';
  return String(p).trim().replace(/\s+/g, '').replace(/^\+86/, '');
}

/**
 * 校验手机号
 */
function isValidPhone(p) {
  return /^1[3-9]\d{9}$/.test(p);
}

/**
 * 校验邮箱
 */
function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

/**
 * 校验密码强度（≥6 位）
 */
function isValidPassword(p) {
  return typeof p === 'string' && p.length >= 6 && p.length <= 64;
}

/**
 * 计算 trial_ends_at（7 天后）
 */
function trialEndsAt() {
  const d = new Date(Date.now() + TRIAL_DAYS * 86400000);
  return d.toISOString();
}

function signToken(user) {
  const payload = { userId: user.id, role: user.role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function rowToUser(row) {
  if (!row) return null;
  const u = { ...row };
  // 规范化字段（去掉 password_hash）
  delete u.password_hash;
  // 重新计算 role（保证最新）
  u.role = roleEngine.resolve(u);
  return u;
}

/**
 * 注册（手机号 + 验证码 + 密码）
 */
async function register({ phone, code, password, nickname }) {
  const ph = normalizePhone(phone);
  if (!isValidPhone(ph)) {
    return { ok: false, code: 4220, message: '手机号格式不正确' };
  }
  if (!password || !isValidPassword(password)) {
    return { ok: false, code: 4220, message: '密码长度需 6-64 位' };
  }
  // 验证短信码
  const vc = await verifyCodeEngine.verify(ph, code);
  if (!vc.ok) {
    return { ok: false, code: 4220, message: vc.message || '验证码无效' };
  }
  // 检查手机号是否已注册
  const exist = await findByPhone(ph);
  if (exist) {
    return { ok: false, code: 4220, message: '该手机号已注册，请直接登录' };
  }
  const hash = bcrypt.hashSync(password, BCRYPT_COST);
  const trialAt = trialEndsAt();
  const nick = nickname || `道友${ph.slice(-4)}`;

  let id;
  if (usingFallback) {
    id = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO users(phone, password_hash, nickname, role, trial_ends_at) VALUES (?, ?, ?, ?, ?)',
        [ph, hash, nick, 'trial', trialAt],
        function (err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });
  } else {
    const r = db.prepare(
      'INSERT INTO users(phone, password_hash, nickname, role, trial_ends_at) VALUES (?, ?, ?, ?, ?)'
    ).run(ph, hash, nick, 'trial', trialAt);
    id = r.lastInsertRowid;
  }
  const user = await getById(id);
  const token = signToken(user);
  return { ok: true, token, user };
}

/**
 * 登录（手机号 + 密码）
 */
async function login({ phone, password }) {
  const ph = normalizePhone(phone);
  if (!isValidPhone(ph) || !password) {
    return { ok: false, code: 4220, message: '手机号或密码错误' };
  }
  const row = await findByPhoneRaw(ph);
  if (!row || !row.password_hash) {
    return { ok: false, code: 4220, message: '账号不存在或密码未设置' };
  }
  const match = bcrypt.compareSync(password, row.password_hash);
  if (!match) {
    return { ok: false, code: 4220, message: '手机号或密码错误' };
  }
  const user = rowToUser(row);
  const token = signToken(user);
  return { ok: true, token, user };
}

/**
 * 验证 Token 并返回用户
 */
function verifyToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return getById(payload.userId);
  } catch (e) {
    return null;
  }
}

function getById(id) {
  if (usingFallback) {
    return new Promise((resolve) => {
      db.get(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`, [id], (err, row) => {
        if (err || !row) return resolve(null);
        resolve(rowToUser(row));
      });
    });
  }
  const row = db.prepare(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`).get(id);
  return Promise.resolve(rowToUser(row));
}

function findByPhone(phone) {
  return findByPhoneRaw(phone).then((row) => rowToUser(row));
}

function findByPhoneRaw(phone) {
  if (usingFallback) {
    return new Promise((resolve) => {
      db.get('SELECT * FROM users WHERE phone = ?', [phone], (err, row) => resolve(row || null));
    });
  }
  return Promise.resolve(db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) || null);
}

// 微信小程序：根据 openid 查找或创建用户
async function findOrCreateByOpenid(openid) {
  if (!openid) return null;
  
  if (typeof db.prepare === 'function') {
    let row = db.prepare('SELECT * FROM users WHERE phone = ?').get('wx_' + openid);
    if (!row) {
      const trialEnds = new Date();
      trialEnds.setDate(trialEnds.getDate() + TRIAL_DAYS);
      const result = db.prepare(
        'INSERT INTO users (phone, role, trial_ends_at, nickname) VALUES (?, ?, ?, ?)'
      ).run('wx_' + openid, 'trial', trialEnds.toISOString(), '微信用户');
      row = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    }
    const now = new Date().toISOString();
    const role = (row.pro_ends_at && row.pro_ends_at > now) ? 'pro'
      : (row.trial_ends_at && row.trial_ends_at > now) ? 'trial'
      : 'free';
    return {
      id: row.id, phone: row.phone, role,
      trial_ends_at: row.trial_ends_at, pro_ends_at: row.pro_ends_at,
      nickname: row.nickname,
    };
  }
  return null;
}

module.exports = {
  register, login, verifyToken, getById, findByPhone,
  findOrCreateByOpenid,
  signToken, isValidPhone, isValidEmail, isValidPassword, normalizePhone,
  TRIAL_DAYS,
};

function issueToken(user) { return signToken({ userId: user.id, role: user.role }); }
