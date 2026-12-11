/**
 * 万象 · 前端鉴权模块
 * 支持「手机验证码」+「邮箱密码」两种登录注册模式
 *
 * 全局：window.txAuth
 */
(function (global) {
  'use strict';

  const TOKEN_KEY = 'tx_token';
  const USER_KEY = 'tx_user';
  const API = {
    sendCode: '/api/auth/send-code',
    register: '/api/auth/register',
    login: '/api/auth/login',
    logout: '/api/auth/logout',
  };

  // ─── 工具：Toast ───
  function toast(msg, type = 'info', duration = 3000) {
    const container = document.getElementById('toastContainer');
    if (!container) { console.log(`[toast ${type}]`, msg); return; }
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  // ─── 工具：fetch 自动带 JWT ───
  async function apiFetch(url, opts = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    opts.headers = opts.headers || {};
    opts.headers['Content-Type'] = 'application/json';
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;
    const r = await fetch(url, opts);
    let d = null;
    try { d = await r.json(); } catch (e) { d = { code: 5000, message: '响应解析失败' }; }
    if (d && d.code !== 0) {
      const err = new Error(d.message || '请求失败');
      err.code = d.code;
      err.data = d.data;
      err.status = r.status;
      throw err;
    }
    return d.data;
  }

  // ─── 状态 ───
  function saveAuth(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    window.dispatchEvent(new CustomEvent('tx:auth:changed', { detail: user }));
  }
  function clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new CustomEvent('tx:auth:changed', { detail: null }));
  }
  function getToken() { return localStorage.getItem(TOKEN_KEY); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function isLoggedIn() { return !!getToken(); }

  // ─── 弹窗：构造 DOM ───
  function buildModal() {
    if (document.getElementById('authModal')) return;
    const wrap = document.createElement('div');
    wrap.id = 'authModal';
    wrap.className = 'modal-backdrop auth-modal';
    wrap.style.display = 'none';
    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <button class="modal__close" aria-label="关闭">×</button>
        <h3 class="modal__title">进入万象</h3>
        <p class="modal__subtitle">注册即送 7 天高级试用</p>
        <div class="auth-tabs">
          <button class="auth-tab is-active" data-mode="phone">📱 手机验证码</button>
          <button class="auth-tab" data-mode="email">📧 邮箱密码</button>
        </div>

        <!-- 手机验证码表单 -->
        <form class="auth-form is-active" data-form="phone">
          <div class="form-group">
            <label>手机号</label>
            <input class="input" type="tel" name="phone" placeholder="11 位手机号" maxlength="11" required>
          </div>
          <div class="form-group">
            <label>验证码</label>
            <div class="auth-row-code">
              <input class="input" type="text" name="code" placeholder="6 位数字" maxlength="6" required>
              <button type="button" class="auth-btn-code" data-action="send-code">获取验证码</button>
            </div>
          </div>
          <div class="form-group">
            <label>设置密码（用于后续登录）</label>
            <input class="input" type="password" name="password" placeholder="6-64 位" minlength="6" maxlength="64" required>
          </div>
          <div class="form-group">
            <label>昵称（可选）</label>
            <input class="input" type="text" name="nickname" placeholder="不填则默认" maxlength="20">
          </div>
          <div class="auth-error" style="display:none"></div>
          <button type="submit" class="btn auth-submit">注册 / 登录</button>
        </form>

        <!-- 邮箱密码表单 -->
        <form class="auth-form" data-form="email">
          <div class="form-group">
            <label>邮箱</label>
            <input class="input" type="email" name="email" placeholder="you@example.com" required>
          </div>
          <div class="form-group">
            <label>密码</label>
            <input class="input" type="password" name="password" placeholder="6-64 位" minlength="6" maxlength="64" required>
          </div>
          <p class="form-hint" style="font-size:0.75rem">邮箱注册 v2.1 暂仅支持密码登录（手机注册为主路径）</p>
          <div class="auth-error" style="display:none"></div>
          <button type="submit" class="btn auth-submit">登 录</button>
        </form>

        <p class="auth-fineprint">登录即同意 <a href="#">用户协议</a> 与 <a href="#">隐私政策</a></p>
      </div>
    `;
    document.body.appendChild(wrap);

    // 关闭
    wrap.querySelector('.modal__close').addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });

    // Tab 切换
    wrap.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        wrap.querySelectorAll('.auth-tab').forEach((t) => t.classList.remove('is-active'));
        wrap.querySelectorAll('.auth-form').forEach((f) => f.classList.remove('is-active'));
        tab.classList.add('is-active');
        const mode = tab.dataset.mode;
        wrap.querySelector(`.auth-form[data-form="${mode}"]`).classList.add('is-active');
        clearError();
      });
    });

    // 发送验证码
    wrap.querySelector('[data-action="send-code"]').addEventListener('click', handleSendCode);
    // 提交
    wrap.querySelectorAll('.auth-form').forEach((f) => f.addEventListener('submit', handleSubmit));
  }

  function showError(form, msg) {
    const el = form.querySelector('.auth-error');
    el.textContent = msg;
    el.style.display = 'block';
  }
  function clearError() {
    document.querySelectorAll('.auth-modal .auth-error').forEach((e) => {
      e.textContent = '';
      e.style.display = 'none';
    });
  }

  // ─── 发送验证码 ───
  let countdownTimer = null;
  async function handleSendCode(e) {
    const btn = e.currentTarget;
    const form = btn.closest('.auth-form');
    const phone = form.querySelector('input[name="phone"]').value.trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      showError(form, '请输入正确的手机号');
      return;
    }
    try {
      btn.disabled = true;
      const data = await apiFetch(API.sendCode, {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      toast(`验证码已发送（开发环境：${data.mock_code}）`, 'success', 5000);
      // 倒计时
      let s = data.expires_in || 60;
      btn.classList.add('is-counting');
      btn.textContent = `${s}s 后重发`;
      countdownTimer && clearInterval(countdownTimer);
      countdownTimer = setInterval(() => {
        s -= 1;
        if (s <= 0) {
          clearInterval(countdownTimer);
          btn.classList.remove('is-counting');
          btn.textContent = '获取验证码';
          btn.disabled = false;
        } else {
          btn.textContent = `${s}s 后重发`;
        }
      }, 1000);
    } catch (err) {
      btn.disabled = false;
      showError(form, err.message || '发送失败');
    }
  }

  // ─── 提交表单 ───
  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const mode = form.dataset.form;
    clearError();
    try {
      let data;
      if (mode === 'phone') {
        const phone = form.querySelector('input[name="phone"]').value.trim();
        const code = form.querySelector('input[name="code"]').value.trim();
        const password = form.querySelector('input[name="password"]').value;
        const nickname = form.querySelector('input[name="nickname"]').value.trim();
        if (!code) { showError(form, '请输入验证码'); return; }
        if (!password || password.length < 6) { showError(form, '密码至少 6 位'); return; }
        data = await apiFetch(API.register, {
          method: 'POST',
          body: JSON.stringify({ phone, code, password, nickname }),
        });
      } else if (mode === 'email') {
        // 邮箱登录（仅支持已存在的账号）
        const email = form.querySelector('input[name="email"]').value.trim();
        const password = form.querySelector('input[name="password"]').value;
        if (!email || !password) { showError(form, '请填写邮箱与密码'); return; }
        // v2.1 邮箱登录复用 /api/auth/login（用 phone 字段占位）
        data = await apiFetch(API.login, {
          method: 'POST',
          body: JSON.stringify({ phone: email, password }),
        });
        // 邮箱暂未实装，给出提示
        if (!data) { showError(form, '邮箱登录 v2.1 暂未开放，请用手机号注册'); return; }
      }
      saveAuth(data.token, data.user);
      toast(`欢迎回来，${data.user.nickname || '道友'} ✨`, 'success');
      close();
    } catch (err) {
      showError(form, err.message || '提交失败');
    }
  }

  function open() {
    buildModal();
    const m = document.getElementById('authModal');
    m.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    // 自动聚焦第一个输入
    setTimeout(() => {
      const first = m.querySelector('.is-active input');
      if (first) first.focus();
    }, 100);
  }
  function close() {
    const m = document.getElementById('authModal');
    if (m) m.style.display = 'none';
    document.body.style.overflow = '';
  }

  // ─── 退出 ───
  async function logout() {
    try { await apiFetch(API.logout, { method: 'POST' }); } catch (e) {}
    clearAuth();
    toast('已退出登录', 'info');
  }

  // ─── 导出 ───
  global.txAuth = {
    open,
    close,
    logout,
    isLoggedIn,
    getToken,
    getUser,
    saveAuth,
    clearAuth,
    apiFetch,
    toast,
  };

  // 启动时：清理潜在过期 token
  document.addEventListener('DOMContentLoaded', () => {
    if (getToken() && !getUser()) {
      // token 存在但 user 丢失，尝试用 /api/user/me 拉取
      apiFetch('/api/user/me').then((u) => {
        if (u) saveAuth(null, u);
      }).catch(() => clearAuth());
    }
  });
})(window);
