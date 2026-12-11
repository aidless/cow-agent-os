/**
 * 万象 · 支付引擎（Mock）
 *
 * 4 状态机：
 *   pending → paid → active → expired
 *                 ↓
 *              cancelled / refunded
 *
 * 套餐：
 *   monthly - 月付 ¥29
 *   yearly  - 年付 ¥299（立省 ¥49）
 */
const crypto = require('crypto');
const { db, usingFallback } = require('../db');
const roleEngine = require('./role-engine');

const PLAN = Object.freeze({ MONTHLY: 'monthly', YEARLY: 'yearly' });
const STATUS = Object.freeze({
  PENDING: 'pending', PAID: 'paid', ACTIVE: 'active',
  EXPIRED: 'expired', CANCELLED: 'cancelled', REFUNDED: 'refunded',
});

const PLAN_PRICE = {
  [PLAN.MONTHLY]: { amount: 29, days: 30, name: '月付' },
  [PLAN.YEARLY]:  { amount: 299, days: 365, name: '年付 · 立省 ¥49' },
};

const VALID_TRANSITIONS = {
  pending:   ['paid', 'cancelled'],
  paid:      ['active', 'refunded', 'cancelled'],
  active:    ['expired', 'refunded', 'cancelled'],
  expired:   [],
  cancelled: [],
  refunded:  [],
};

function generateOrderId() {
  return 'TX' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateTxnId() {
  return 'MOCK_TXN_' + crypto.randomBytes(8).toString('hex').toUpperCase();
}

function canTransition(from, to) {
  return (VALID_TRANSITIONS[from] || []).includes(to);
}

function getPlanMeta(plan) {
  if (!PLAN_PRICE[plan]) return null;
  return PLAN_PRICE[plan];
}

/**
 * 创建订单 — 返回 DB 自增 id 作为 orderId，便于 mockPay 按数字 ID 查询
 */
async function createOrder(userId, plan) {
  if (!userId) return { ok: false, code: 4001, message: '未登录' };
  if (!PLAN_PRICE[plan]) {
    return { ok: false, code: 4220, message: '套餐类型不支持' };
  }
  const meta = PLAN_PRICE[plan];
  const now = new Date().toISOString();
  let lastId = null;
  if (usingFallback) {
    lastId = await new Promise((resolve, reject) => {
      db.run(
        'INSERT INTO subscriptions(user_id, plan, status, amount, created_at) VALUES (?, ?, ?, ?, ?)',
        [userId, plan, STATUS.PENDING, meta.amount, now],
        function (err) { err ? reject(err) : resolve(this.lastID); }
      );
    });
  } else {
    const info = db.prepare(
      'INSERT INTO subscriptions(user_id, plan, status, amount, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, plan, STATUS.PENDING, meta.amount, now);
    lastId = info.lastInsertRowid;
  }
  const orderId = String(lastId);
  return {
    ok: true,
    data: {
      orderId,
      id: lastId,
      plan,
      planName: meta.name,
      amount: meta.amount,
      status: STATUS.PENDING,
      qrcode_url: `mock://pay/${lastId}`, // Mock 占位
      createdAt: now,
    },
  };
}

/**
 * Mock 支付：把订单置为 paid + active，更新 users 表
 */
async function mockPay(orderId, userId) {
  if (!orderId) return { ok: false, code: 4220, message: '缺少 orderId' };
  const numericId = Number(orderId);
  if (Number.isNaN(numericId) || numericId <= 0) {
    return { ok: false, code: 4220, message: '无效 orderId' };
  }
  let order = null;
  if (usingFallback) {
    order = await new Promise((resolve) => {
      db.get('SELECT * FROM subscriptions WHERE id = ?', [numericId], (err, row) => resolve(row || null));
    });
  } else {
    order = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(numericId) || null;
  }
  if (!order) {
    return { ok: false, code: 4100, message: '订单不存在' };
  }
  if (userId && order.user_id !== userId) {
    return { ok: false, code: 4003, message: '订单不属于当前用户' };
  }
  if (order.status !== STATUS.PENDING) {
    return { ok: false, code: 4220, message: `订单状态异常：${order.status}` };
  }
  if (!canTransition(order.status, STATUS.PAID)) {
    return { ok: false, code: 4220, message: '订单无法支付' };
  }
  const meta = PLAN_PRICE[order.plan];
  const now = new Date();
  const endsAt = new Date(now.getTime() + meta.days * 86400000).toISOString();
  const paidAt = now.toISOString();
  const txnId = generateTxnId();

  // 写库：order → paid → active + 更新 users.pro_ends_at
  if (usingFallback) {
    await new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN');
        db.run(
          'UPDATE subscriptions SET status = ?, paid_at = ?, mock_txn_id = ? WHERE id = ?',
          [STATUS.PAID, paidAt, txnId, order.id],
          (e1) => e1 ? reject(e1) : null
        );
        db.run(
          'UPDATE subscriptions SET status = ?, started_at = ?, ends_at = ? WHERE id = ?',
          [STATUS.ACTIVE, paidAt, endsAt, order.id],
          (e2) => e2 ? reject(e2) : null
        );
        db.run(
          'UPDATE users SET pro_ends_at = ? WHERE id = ?',
          [endsAt, order.user_id],
          (e3) => e3 ? reject(e3) : null
        );
        db.run('COMMIT', (e4) => e4 ? reject(e4) : resolve());
      });
    });
  } else {
    const tx = db.transaction(() => {
      db.prepare('UPDATE subscriptions SET status = ?, paid_at = ?, mock_txn_id = ? WHERE id = ?')
        .run(STATUS.PAID, paidAt, txnId, order.id);
      db.prepare('UPDATE subscriptions SET status = ?, started_at = ?, ends_at = ? WHERE id = ?')
        .run(STATUS.ACTIVE, paidAt, endsAt, order.id);
      db.prepare('UPDATE users SET pro_ends_at = ? WHERE id = ?')
        .run(endsAt, order.user_id);
    });
    tx();
  }

  return {
    ok: true,
    data: {
      orderId: order.id,
      mockTxnId: txnId,
      status: STATUS.ACTIVE,
      plan: order.plan,
      proUntil: endsAt,
      paidAt,
    },
  };
}

/**
 * 查询当前生效订阅
 */
async function getActive(userId) {
  if (!userId) return { ok: true, data: null };
  let row = null;
  if (usingFallback) {
    row = await new Promise((resolve) => {
      db.get(
        `SELECT * FROM subscriptions WHERE user_id = ? AND status IN ('active', 'paid') ORDER BY id DESC LIMIT 1`,
        [userId],
        (err, r) => resolve(r || null)
      );
    });
  } else {
    row = db.prepare(
      `SELECT * FROM subscriptions WHERE user_id = ? AND status IN ('active', 'paid') ORDER BY id DESC LIMIT 1`
    ).get(userId) || null;
  }
  if (!row) return { ok: true, data: null };

  // 自动判断是否过期
  if (row.ends_at && Date.parse(row.ends_at) < Date.now()) {
    if (!usingFallback) {
      db.prepare('UPDATE subscriptions SET status = ? WHERE id = ?').run(STATUS.EXPIRED, row.id);
    } else {
      db.run('UPDATE subscriptions SET status = ? WHERE id = ?', [STATUS.EXPIRED, row.id]);
    }
    return { ok: true, data: null };
  }
  return {
    ok: true,
    data: {
      id: row.id,
      plan: row.plan,
      planName: PLAN_PRICE[row.plan]?.name || row.plan,
      status: row.status,
      amount: row.amount,
      startedAt: row.started_at,
      endsAt: row.ends_at,
      paidAt: row.paid_at,
      mockTxnId: row.mock_txn_id,
    },
  };
}

/**
 * 取消订阅（仅 pending 状态可取消）
 */
async function cancel(orderId, userId) {
  let order = null;
  if (usingFallback) {
    order = await new Promise((resolve) => {
      db.get('SELECT * FROM subscriptions WHERE id = ?', [orderId], (err, r) => resolve(r || null));
    });
  } else {
    order = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(orderId) || null;
  }
  if (!order) return { ok: false, code: 4100, message: '订单不存在' };
  if (userId && order.user_id !== userId) return { ok: false, code: 4003, message: '无权操作' };
  if (!canTransition(order.status, STATUS.CANCELLED)) {
    return { ok: false, code: 4220, message: '当前状态不可取消' };
  }
  if (usingFallback) {
    await new Promise((resolve) => {
      db.run('UPDATE subscriptions SET status = ? WHERE id = ?', [STATUS.CANCELLED, order.id], () => resolve());
    });
  } else {
    db.prepare('UPDATE subscriptions SET status = ? WHERE id = ?').run(STATUS.CANCELLED, order.id);
  }
  return { ok: true, data: { orderId: order.id, status: STATUS.CANCELLED } };
}

/**
 * 定时任务：把过期 active 置 expired
 */
function expireSweep() {
  if (usingFallback) {
    db.run('UPDATE subscriptions SET status = ? WHERE status = ? AND ends_at < ?', [STATUS.EXPIRED, STATUS.ACTIVE, new Date().toISOString()]);
    return 0;
  }
  const r = db.prepare('UPDATE subscriptions SET status = ? WHERE status = ? AND ends_at < ?')
    .run(STATUS.EXPIRED, STATUS.ACTIVE, new Date().toISOString());
  return r.changes || 0;
}

module.exports = {
  PLAN,
  STATUS,
  PLAN_PRICE,
  createOrder,
  mockPay,
  getActive,
  cancel,
  expireSweep,
  canTransition,
  getPlanMeta,
};
