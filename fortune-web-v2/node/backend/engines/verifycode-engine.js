/**
 * 万象 · 验证码引擎
 *
 * 验证码规则：
 *   - 6 位数字
 *   - 有效期 60 秒
 *   - 同一手机号 60s 内只能发 1 次（冷却）
 *   - 启动时清理过期（由 db.js 负责）
 */
const { db, usingFallback } = require('../db');
const crypto = require('crypto');

const EXPIRE_SECONDS = 60;
const COOLDOWN_SECONDS = 60;

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * 生成验证码（同时承担 60s 冷却）
 * @param {string} phone
 * @returns {Promise<{code:string, expires_at:string, cooldown:number}>}
 */
function generate(phone) {
  if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
    return Promise.reject(new Error('手机号格式不正确'));
  }
  // 查最近一条：是否在冷却内
  return checkCooldown(phone).then((last) => {
    const now = Date.now();
    if (last) {
      const lastTs = Date.parse(last.created_at + 'Z'); // SQLite 默认 UTC
      const remain = COOLDOWN_SECONDS * 1000 - (now - lastTs);
      if (remain > 0) {
        const err = new Error(`请 ${Math.ceil(remain / 1000)} 秒后再发`);
        err.cooldown = Math.ceil(remain / 1000);
        err.code = 4220;
        throw err;
      }
    }
    const code = generateCode();
    const expiresAt = new Date(now + EXPIRE_SECONDS * 1000).toISOString();
    if (usingFallback) {
      return new Promise((resolve, reject) => {
        db.run(
          'INSERT INTO sms_codes(phone, code, expires_at, used) VALUES (?, ?, ?, 0)',
          [phone, code, expiresAt],
          (err) => err ? reject(err) : resolve({ code, expires_at: expiresAt, cooldown: EXPIRE_SECONDS })
        );
      });
    }
    db.prepare('INSERT INTO sms_codes(phone, code, expires_at, used) VALUES (?, ?, ?, 0)')
      .run(phone, code, expiresAt);
    return { code, expires_at: expiresAt, cooldown: EXPIRE_SECONDS };
  });
}

function checkCooldown(phone) {
  if (usingFallback) {
    return new Promise((resolve) => {
      db.get(
        'SELECT * FROM sms_codes WHERE phone = ? ORDER BY id DESC LIMIT 1',
        [phone],
        (err, row) => resolve(row || null)
      );
    });
  }
  return Promise.resolve(
    db.prepare('SELECT * FROM sms_codes WHERE phone = ? ORDER BY id DESC LIMIT 1').get(phone) || null
  );
}

/**
 * 校验并消费验证码
 * @returns {Promise<{ok:boolean, message?:string}>}
 */
function verify(phone, code) {
  if (!phone || !code) return Promise.resolve({ ok: false, message: '缺少手机号或验证码' });
  if (usingFallback) {
    return new Promise((resolve) => {
      db.get(
        'SELECT * FROM sms_codes WHERE phone = ? AND used = 0 ORDER BY id DESC LIMIT 1',
        [phone],
        (err, row) => {
          if (err) return resolve({ ok: false, message: '数据库错误' });
          if (!row) return resolve({ ok: false, message: '请先获取验证码' });
          if (Date.parse(row.expires_at) < Date.now()) return resolve({ ok: false, message: '验证码已过期' });
          if (row.code !== code) return resolve({ ok: false, message: '验证码不正确' });
          db.run('UPDATE sms_codes SET used = 1 WHERE id = ?', [row.id], () => {
            resolve({ ok: true });
          });
        }
      );
    });
  }
  // better-sqlite3
  const row = db.prepare(
    'SELECT * FROM sms_codes WHERE phone = ? AND used = 0 ORDER BY id DESC LIMIT 1'
  ).get(phone);
  if (!row) return Promise.resolve({ ok: false, message: '请先获取验证码' });
  if (Date.parse(row.expires_at) < Date.now()) return Promise.resolve({ ok: false, message: '验证码已过期' });
  if (row.code !== code) return Promise.resolve({ ok: false, message: '验证码不正确' });
  db.prepare('UPDATE sms_codes SET used = 1 WHERE id = ?').run(row.id);
  return Promise.resolve({ ok: true });
}

/**
 * 清理过期 / 已使用验证码（启动时由 db.js 兜底，此处为可手动调用）
 */
function cleanup() {
  const now = new Date().toISOString();
  if (usingFallback) {
    return new Promise((resolve) => {
      db.run('DELETE FROM sms_codes WHERE expires_at < ? OR used = 1', [now], () => resolve(0));
    });
  }
  const r = db.prepare('DELETE FROM sms_codes WHERE expires_at < ? OR used = 1').run(now);
  return Promise.resolve(r.changes || 0);
}

module.exports = {
  generate,
  verify,
  cleanup,
  EXPIRE_SECONDS,
  COOLDOWN_SECONDS,
};
