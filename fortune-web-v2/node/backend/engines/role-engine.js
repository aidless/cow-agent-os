/**
 * 万象 · 角色解析引擎
 * 根据 users 表的 trial_ends_at / pro_ends_at 计算当前生效角色
 *
 * 解析规则（按优先级）：
 *   1. pro_ends_at > now  → 'pro'
 *   2. trial_ends_at > now → 'trial'
 *   3. else → 'free'
 */
const ROLE = Object.freeze({ FREE: 'free', TRIAL: 'trial', PRO: 'pro' });

/**
 * 解析角色
 * @param {Object|null|undefined} user - users 表行（可空）
 * @returns {string} 'free' | 'trial' | 'pro'
 */
function resolve(user) {
  if (!user) return ROLE.FREE;
  const now = Date.now();
  if (user.pro_ends_at) {
    const t = Date.parse(user.pro_ends_at);
    if (!Number.isNaN(t) && t > now) return ROLE.PRO;
  }
  if (user.trial_ends_at) {
    const t = Date.parse(user.trial_ends_at);
    if (!Number.isNaN(t) && t > now) return ROLE.TRIAL;
  }
  return ROLE.FREE;
}

/**
 * 是否 Pro 生效
 */
function isProActive(user) {
  return resolve(user) === ROLE.PRO;
}

/**
 * 是否试用生效
 */
function isTrialActive(user) {
  return resolve(user) === ROLE.TRIAL;
}

/**
 * 试用 / Pro 剩余天数（向上取整）
 * @returns {number} 剩余天数；未生效返回 0
 */
function remainingDays(user) {
  if (!user) return 0;
  const now = Date.now();
  const target = user.pro_ends_at && Date.parse(user.pro_ends_at) > now
    ? user.pro_ends_at
    : (user.trial_ends_at && Date.parse(user.trial_ends_at) > now ? user.trial_ends_at : null);
  if (!target) return 0;
  const ms = Date.parse(target) - now;
  return Math.max(0, Math.ceil(ms / 86400000));
}

module.exports = {
  ROLE,
  resolve,
  isProActive,
  isTrialActive,
  remainingDays,
};
