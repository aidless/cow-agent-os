/**
 * 万象 · 数据库初始化
 * 单一职责：建表 + 启动清理过期数据 + 提供 db 实例
 *
 * 表结构（5 张）：
 *   users         - 用户主表
 *   sms_codes     - 短信验证码（60s 过期，启动时清理）
 *   usage_records - 配额计数（按 user_id + action_type + action_date 联合唯一）
 *   subscriptions - 订阅/支付订单
 *   chart_history - 命盘历史（仅建表，本期不写）
 *
 * SQLite 模式：WAL（性能 + 并发最佳）
 */
const path = require('path');
const fs = require('fs');

// 兼容 better-sqlite3 与 sqlite3（编译失败时降级）
let Database;
let usingFallback = false;
try {
  Database = require('better-sqlite3');
} catch (e) {
  console.warn('[db] better-sqlite3 加载失败，降级到 sqlite3 异步 API:', e.message);
  Database = require('sqlite3').Database;
  usingFallback = true;
}

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'taixuan.db');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// 初始化连接
const db = usingFallback
  ? new Database(DB_PATH)
  : new Database(DB_PATH);

if (!usingFallback) {
  // WAL 模式：并发读写性能最佳（仅 better-sqlite3 支持 PRAGMA 同步）
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
}

// ────────── DDL ──────────
const DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT,
    nickname TEXT,
    role TEXT DEFAULT 'free',
    created_at TEXT DEFAULT (datetime('now')),
    trial_ends_at TEXT,
    pro_ends_at TEXT,
    avatar_url TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sms_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sms_phone ON sms_codes(phone, used, expires_at)`,
  `CREATE TABLE IF NOT EXISTS usage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    action_type TEXT NOT NULL,
    action_date TEXT NOT NULL,
    count INTEGER DEFAULT 0,
    UNIQUE(user_id, action_type, action_date)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_usage_user_date ON usage_records(user_id, action_date)`,
  `CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan TEXT NOT NULL,
    status TEXT NOT NULL,
    amount REAL,
    started_at TEXT,
    ends_at TEXT,
    paid_at TEXT,
    mock_txn_id TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sub_user_status ON subscriptions(user_id, status)`,
  `CREATE TABLE IF NOT EXISTS chart_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    chart_type TEXT,
    input_json TEXT,
    output_json TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    scenario TEXT NOT NULL,
    primary_engine TEXT NOT NULL,
    chart_data TEXT,
    reading TEXT NOT NULL,
    summary TEXT,
    unlocked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id, created_at DESC)`,
];

// 执行 DDL（兼容两种 API）
function exec(sql) {
  if (usingFallback) {
    return new Promise((resolve, reject) => db.exec(sql, (err) => err ? reject(err) : resolve()));
  }
  db.exec(sql);
  return Promise.resolve();
}

async function init() {
  for (const sql of DDL) {
    await exec(sql);
  }
  // 启动时清理过期验证码
  const cleaned = cleanupExpiredCodes();
  console.log(`[db] SQLite 已就绪 · WAL=${usingFallback ? 'off' : 'on'} · 清理过期验证码 ${cleaned} 条`);
}

/**
 * 清理过期验证码（启动调用一次 + 可选定时任务）
 * @returns {number} 删除条数
 */
function cleanupExpiredCodes() {
  const now = new Date().toISOString();
  if (usingFallback) {
    // sqlite3 异步 API 不返回 changes；这里用同步语义不强求
    db.run('DELETE FROM sms_codes WHERE expires_at < ? OR used = 1', [now]);
    return 0;
  }
  const r = db.prepare('DELETE FROM sms_codes WHERE expires_at < ? OR used = 1').run(now);
  return r.changes || 0;
}

// 立即执行（保证 require 之后表已存在）
init().catch((e) => console.error('[db] 初始化失败:', e));

module.exports = {
  db,
  usingFallback,
  init,
  cleanupExpiredCodes,
  DB_PATH,
};
