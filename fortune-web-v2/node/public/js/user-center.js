/**
 * 万象 · 个人中心模块
 *
 * 全局：window.txUserCenter
 * 负责：渲染顶栏用户菜单 / 个人中心弹窗 / 订阅状态 / 退出登录
 */
(function (global) {
  'use strict';

  const API = {
    me: '/api/user/me',
    quota: '/api/user/quota',
    subscription: '/api/payment/subscription',
  };

  const ROLE_LABEL = { free: 'FREE', trial: 'TRIAL · 试用中', pro: 'PRO · 会员', anonymous: '游客' };

  // ─── 顶栏渲染 ───
  function renderTopBar() {
    const user = window.txAuth.getUser();
    const loginBtn = document.getElementById('loginBtn');
    const userBtn = document.getElementById('userInfoBtn');
    if (!loginBtn || !userBtn) return;

    if (user && user.id) {
      loginBtn.style.display = 'none';
      userBtn.style.display = 'flex';
      const avatar = document.getElementById('userAvatar');
      const name = document.getElementById('userName');
      const role = document.getElementById('userRole');
      const cd = document.getElementById('userCountdown');
      if (avatar) avatar.textContent = (user.nickname || '道').slice(0, 1);
      if (name) name.textContent = user.nickname || `道友${String(user.phone || '').slice(-4)}`;
      if (role) {
        role.textContent = ROLE_LABEL[user.role] || 'FREE';
        role.style.color = user.role === 'pro' ? 'var(--color-gold)' : (user.role === 'trial' ? 'var(--color-purple-light)' : 'var(--color-text-dim)');
      }
      updateCountdown(cd);
    } else {
      loginBtn.style.display = 'inline-flex';
      userBtn.style.display = 'none';
    }
  }

  function updateCountdown(el) {
    if (!el) return;
    const user = window.txAuth.getUser();
    if (!user) { el.textContent = ''; return; }
    const target = user.pro_ends_at || user.trial_ends_at;
    if (!target) { el.textContent = ''; return; }
    const ms = Date.parse(target) - Date.now();
    if (ms <= 0) { el.textContent = ''; return; }
    const days = Math.ceil(ms / 86400000);
    el.textContent = `剩余 ${days} 天`;
  }

  // 每分钟刷新一次倒计时
  setInterval(() => {
    const cd = document.getElementById('userCountdown');
    if (cd) updateCountdown(cd);
    // 同步拉一次最新 me（角色可能升级）
    if (window.txAuth.isLoggedIn()) {
      window.txAuth.apiFetch(API.me).then((u) => {
        if (u) window.txAuth.saveAuth(null, u);
      }).catch(() => {});
    }
  }, 60 * 1000);

  // ─── 配额展示 ───
  async function refreshQuota() {
    try {
      const data = await window.txAuth.apiFetch(API.quota);
      // 顶栏 tag
      const tag = document.getElementById('userQuotaTag');
      if (tag) {
        if (data.limit.ai === 'unlimited' || data.limit.ai === Infinity) {
          tag.textContent = 'Pro · 无限次';
          tag.style.color = 'var(--color-gold)';
        } else {
          tag.textContent = `今日剩余 AI ${data.remaining.ai}/${data.limit.ai} · 排盘 ${data.remaining.chart}/${data.limit.chart}`;
          tag.style.color = '';
        }
      }
      // 各 Tab 底部的 quota-bar
      document.querySelectorAll('.quota-bar').forEach((bar) => {
        const actionType = bar.dataset.quota;
        if (!actionType) return;
        const limit = data.limit[actionType];
        const remaining = data.remaining[actionType];
        const used = data.used[actionType];
        const strong = bar.querySelector('strong');
        const isUnlimited = limit === 'unlimited' || limit === Infinity;
        if (isUnlimited) {
          if (strong) strong.textContent = '∞ (Pro)';
          bar.classList.remove('is-low');
        } else {
          if (strong) strong.textContent = `${remaining}/${limit} (今日)`;
          if (remaining === 0) bar.classList.add('is-low');
          else bar.classList.remove('is-low');
        }
      });
      // AI Tab 升级提示
      const upgrade = document.getElementById('aiUpgradePrompt');
      if (upgrade) {
        const isPro = data.role === 'pro';
        const showUpgrade = !isPro && data.remaining.ai <= 1;
        upgrade.style.display = showUpgrade ? 'flex' : 'none';
      }
    } catch (e) {
      console.warn('refresh quota failed', e);
    }
  }

  // ─── 顶栏下拉菜单 ───
  function toggleDropdown(e) {
    e.stopPropagation();
    const menu = document.getElementById('userMenu');
    if (!menu) return;
    menu.classList.toggle('is-open');
  }
  document.addEventListener('click', (e) => {
    const menu = document.getElementById('userMenu');
    if (menu && menu.classList.contains('is-open') && !menu.contains(e.target)) {
      menu.classList.remove('is-open');
    }
  });

  // ─── 个人中心弹窗 ───
  let centerModal = null;
  function buildCenterModal() {
    if (centerModal) return centerModal;
    const wrap = document.createElement('div');
    wrap.id = 'userCenterModal';
    wrap.className = 'modal-backdrop';
    wrap.style.display = 'none';
    wrap.innerHTML = `
      <div class="modal modal--wide" role="dialog" aria-modal="true">
        <button class="modal__close">×</button>
        <h3 class="modal__title">个人中心</h3>
        <div data-section="loading" style="text-align:center;padding:var(--space-5)">
          <div class="loading-spin"></div>
        </div>
        <div data-section="content" style="display:none">
          <div class="info-grid" style="margin-bottom:var(--space-5)">
            <div class="info-item"><div class="label">昵称</div><div class="value" data-k="nickname">--</div></div>
            <div class="info-item"><div class="label">手机</div><div class="value" data-k="phone">--</div></div>
            <div class="info-item"><div class="label">角色</div><div class="value" data-k="role">--</div></div>
            <div class="info-item"><div class="label">注册时间</div><div class="value" data-k="created">--</div></div>
          </div>
          <h4 style="font-family:var(--font-serif);color:var(--color-gold);margin-bottom:var(--space-3)">今日配额</h4>
          <div class="info-grid" style="margin-bottom:var(--space-5)">
            <div class="info-item"><div class="label">AI 问答</div><div class="value" data-k="ai">--</div></div>
            <div class="info-item"><div class="label">排盘</div><div class="value" data-k="chart">--</div></div>
            <div class="info-item"><div class="label">试用到期</div><div class="value" data-k="trial">--</div></div>
            <div class="info-item"><div class="label">Pro 到期</div><div class="value" data-k="pro">--</div></div>
          </div>
          <h4 style="font-family:var(--font-serif);color:var(--color-gold);margin-bottom:var(--space-3)">订阅状态</h4>
          <div data-section="sub" style="margin-bottom:var(--space-5)">
            <p class="tx-dim">加载中…</p>
          </div>
          <div style="display:flex;gap:var(--space-2);justify-content:center">
            <button class="btn" data-action="upgrade">升级 / 续费 Pro</button>
            <button class="btn btn--ghost" data-action="logout">退出登录</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    wrap.querySelector('.modal__close').addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('[data-action="logout"]').addEventListener('click', () => {
      window.txAuth.logout();
      close();
    });
    wrap.querySelector('[data-action="upgrade"]').addEventListener('click', () => {
      close();
      window.txPaywall.open();
    });
    centerModal = wrap;
    return wrap;
  }

  function open() {
    if (!window.txAuth.isLoggedIn()) {
      window.txAuth.open();
      return;
    }
    const m = buildCenterModal();
    m.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    m.querySelector('[data-section="loading"]').style.display = 'block';
    m.querySelector('[data-section="content"]').style.display = 'none';
    // 拉数据
    Promise.all([
      window.txAuth.apiFetch(API.me).catch(() => null),
      window.txAuth.apiFetch(API.quota).catch(() => null),
      window.txAuth.apiFetch(API.subscription).catch(() => null),
    ]).then(([me, quota, sub]) => {
      m.querySelector('[data-section="loading"]').style.display = 'none';
      m.querySelector('[data-section="content"]').style.display = 'block';
      const setText = (k, v) => {
        const el = m.querySelector(`[data-k="${k}"]`);
        if (el) el.textContent = v || '--';
      };
      if (me) {
        setText('nickname', me.nickname);
        setText('phone', me.phone);
        setText('role', ROLE_LABEL[me.role] || me.role);
        setText('created', (me.created_at || '').slice(0, 10));
        // 同步本地 user
        window.txAuth.saveAuth(null, me);
      }
      if (quota) {
        const isAiUnlimited = quota.limit.ai === 'unlimited' || quota.limit.ai === Infinity;
        const isChartUnlimited = quota.limit.chart === 'unlimited' || quota.limit.chart === Infinity;
        setText('ai', isAiUnlimited ? '∞ (Pro)' : `${quota.remaining.ai}/${quota.limit.ai}`);
        setText('chart', isChartUnlimited ? '∞ (Pro)' : `${quota.remaining.chart}/${quota.limit.chart}`);
      }
      if (me) {
        setText('trial', me.trial_ends_at ? (me.trial_ends_at > new Date().toISOString() ? me.trial_ends_at.slice(0, 10) : '已过期') : '无');
        setText('pro', me.pro_ends_at ? (me.pro_ends_at > new Date().toISOString() ? me.pro_ends_at.slice(0, 10) : '未订阅') : '未订阅');
      }
      // 订阅
      const subEl = m.querySelector('[data-section="sub"]');
      if (sub && sub.data) {
        subEl.innerHTML = `
          <div class="card">
            <div class="card__title">${sub.data.planName} · ${sub.data.status}</div>
            <div class="card__body">
              金额：¥${sub.data.amount}<br>
              有效期：${(sub.data.startedAt || '').slice(0, 10)} ~ ${(sub.data.endsAt || '').slice(0, 10)}<br>
              ${sub.data.mockTxnId ? '交易号：' + sub.data.mockTxnId : ''}
            </div>
          </div>
        `;
      } else {
        subEl.innerHTML = `<p class="tx-dim">暂无有效订阅</p>`;
      }
    });
  }

  function openSubscription() {
    open();
  }

  function close() {
    if (centerModal) centerModal.style.display = 'none';
    document.body.style.overflow = '';
  }

  // ─── 监听 auth 变化 ───
  window.addEventListener('tx:auth:changed', () => {
    renderTopBar();
    refreshQuota();
  });

  // ─── 暴露 ───
  global.txUserCenter = {
    open,
    close,
    openSubscription,
    toggleDropdown,
    refreshQuota,
    renderTopBar,
    logout: () => window.txAuth.logout(),
  };

  // 启动
  document.addEventListener('DOMContentLoaded', () => {
    renderTopBar();
    refreshQuota();
  });
})(window);
