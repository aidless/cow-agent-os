/**
 * 万象 · 付费墙模块
 *
 * 全局：window.txPaywall
 * 用法：txPaywall.open('ai' | 'chart')
 */
(function (global) {
  'use strict';

  const API = {
    plans: '/api/payment/create-order',
    pay: '/api/payment/mock-pay',
    cancel: '/api/payment/cancel',
  };

  // ─── 弹窗 DOM ───
  function buildModal() {
    if (document.getElementById('paywallModal')) return;
    const wrap = document.createElement('div');
    wrap.id = 'paywallModal';
    wrap.className = 'modal-backdrop paywall-modal';
    wrap.style.display = 'none';
    wrap.innerHTML = `
      <div class="modal modal--wide" role="dialog" aria-modal="true">
        <button class="modal__close" aria-label="关闭">×</button>

        <!-- 阶段 1：套餐选择 -->
        <div data-stage="plans">
          <div class="paywall-hero">
            <div class="paywall-hero__icon">🌌</div>
            <h2 class="paywall-hero__title">解锁完整万象</h2>
            <p class="paywall-hero__sub" data-reason>继续使用高级功能</p>
          </div>
          <div class="paywall-benefits">
            <div class="paywall-benefit">
              <span class="paywall-benefit__icon">🤖</span>
              <div class="paywall-benefit__text"><strong>AI 无限次</strong>DeepSeek 历数问答不再限额</div>
            </div>
            <div class="paywall-benefit">
              <span class="paywall-benefit__icon">🌟</span>
              <div class="paywall-benefit__text"><strong>排盘无限次</strong>吠陀 / 八字 / 合盘随意推演</div>
            </div>
            <div class="paywall-benefit">
              <span class="paywall-benefit__icon">💾</span>
              <div class="paywall-benefit__text"><strong>跨设备同步</strong>多端访问你的命盘库</div>
            </div>
            <div class="paywall-benefit">
              <span class="paywall-benefit__icon">🎁</span>
              <div class="paywall-benefit__text"><strong>新功能优先</strong>VIP 通道 · 客服支持</div>
            </div>
          </div>
          <div class="paywall-plans">
            <div class="paywall-plan" data-plan="monthly">
              <div class="paywall-plan__name">月付</div>
              <div class="paywall-plan__price">¥29<small>/月</small></div>
              <div class="paywall-plan__per">约 0.97 元/天</div>
            </div>
            <div class="paywall-plan is-selected" data-plan="yearly">
              <span class="paywall-plan__ribbon">立省 ¥49</span>
              <div class="paywall-plan__name">年付</div>
              <div class="paywall-plan__price">¥299<small>/年</small></div>
              <div class="paywall-plan__per">约 0.82 元/天</div>
            </div>
          </div>
          <button class="btn btn--block" data-action="next">下一步 · 支付</button>
          <p class="paywall-trial">已有账号？<a href="#" data-action="switch-login">先登录</a> · 7 天免费试用 <a href="#" data-action="use-trial">立即领取</a></p>
        </div>

        <!-- 阶段 2：支付（Mock） -->
        <div data-stage="pay" style="display:none">
          <div class="paywall-hero">
            <div class="paywall-hero__icon">💎</div>
            <h2 class="paywall-hero__title">扫码支付</h2>
            <p class="paywall-hero__sub">金额：<strong data-amount>¥299</strong></p>
          </div>
          <div class="paywall-qr">
            <div class="paywall-qr__placeholder"><span>Mock 二维码<br>（开发环境）</span></div>
            <p class="paywall-qr__hint">订单号：<strong data-order-id>--</strong><br>请使用 <strong>支付宝 / 微信</strong> 扫码<br><span style="color:var(--color-text-dim);font-size:0.75rem">（点击下方按钮模拟支付成功）</span></p>
          </div>
          <button class="btn btn--block" data-action="mock-pay">我已支付（Mock 模拟）</button>
          <p style="text-align:center;margin-top:var(--space-3)"><a href="#" data-action="back" style="color:var(--color-text-dim);font-size:0.85rem">‹ 返回选择套餐</a></p>
        </div>

        <!-- 阶段 3：成功 -->
        <div data-stage="success" style="display:none">
          <div class="paywall-hero">
            <div class="paywall-hero__icon">🎉</div>
            <h2 class="paywall-hero__title">升级成功！</h2>
            <p class="paywall-hero__sub">Pro 有效期至 <strong data-until>--</strong><br>感谢支持万象 🙏</p>
          </div>
          <button class="btn btn--block" data-action="close">开始无限次探索</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    // 事件绑定
    wrap.querySelector('.modal__close').addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });

    // 套餐选择
    wrap.querySelectorAll('.paywall-plan').forEach((p) => {
      p.addEventListener('click', () => {
        wrap.querySelectorAll('.paywall-plan').forEach((x) => x.classList.remove('is-selected'));
        p.classList.add('is-selected');
      });
    });

    // 下一步
    wrap.querySelector('[data-action="next"]').addEventListener('click', createOrder);

    // mock 支付
    wrap.querySelector('[data-action="mock-pay"]').addEventListener('click', doMockPay);

    // 返回
    wrap.querySelector('[data-action="back"]').addEventListener('click', (e) => {
      e.preventDefault();
      switchStage('plans');
    });

    // 登录切换
    wrap.querySelector('[data-action="switch-login"]').addEventListener('click', (e) => {
      e.preventDefault();
      close();
      window.txAuth.open();
    });

    // 试用（v2.1 占位：未登录走注册，已登录直接关闭）
    wrap.querySelector('[data-action="use-trial"]').addEventListener('click', (e) => {
      e.preventDefault();
      if (window.txAuth.isLoggedIn()) {
        window.txAuth.toast('您当前已是注册用户，7 天试用已开始！', 'success');
        close();
      } else {
        close();
        window.txAuth.open();
      }
    });

    // 成功关闭
    wrap.querySelector('[data-action="close"]').addEventListener('click', () => {
      close();
      window.location.reload();
    });
  }

  function switchStage(stage) {
    const m = document.getElementById('paywallModal');
    if (!m) return;
    m.querySelectorAll('[data-stage]').forEach((s) => s.style.display = 'none');
    m.querySelector(`[data-stage="${stage}"]`).style.display = 'block';
  }

  function getSelectedPlan() {
    const m = document.getElementById('paywallModal');
    if (!m) return 'yearly';
    const el = m.querySelector('.paywall-plan.is-selected');
    return el ? el.dataset.plan : 'yearly';
  }

  async function createOrder() {
    if (!window.txAuth.isLoggedIn()) {
      window.txAuth.toast('请先登录', 'warn');
      window.txAuth.open();
      return;
    }
    const plan = getSelectedPlan();
    try {
      const data = await window.txAuth.apiFetch(API.plans, {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      const m = document.getElementById('paywallModal');
      m.querySelector('[data-amount]').textContent = `¥${data.amount}`;
      m.querySelector('[data-order-id]').textContent = data.orderId;
      m.dataset.orderId = data.orderId;
      switchStage('pay');
    } catch (e) {
      window.txAuth.toast(e.message || '创建订单失败', 'error');
    }
  }

  async function doMockPay() {
    const m = document.getElementById('paywallModal');
    const orderId = m.dataset.orderId;
    if (!orderId) {
      window.txAuth.toast('订单不存在', 'error');
      return;
    }
    try {
      const data = await window.txAuth.apiFetch(API.pay, {
        method: 'POST',
        body: JSON.stringify({ orderId }),
      });
      m.querySelector('[data-until]').textContent = (data.proUntil || '').slice(0, 10);
      // 刷新本地 user 信息
      try {
        const me = await window.txAuth.apiFetch('/api/user/me');
        if (me) window.txAuth.saveAuth(null, me);
      } catch (e) {}
      switchStage('success');
    } catch (e) {
      window.txAuth.toast(e.message || '支付失败', 'error');
    }
  }

  function open(reason) {
    // 本站不提供付费：额度用完只做说明，不进入任何购买流程
    const msg = '今日演示额度已用完 · 本站是个人学习项目，不提供付费解锁';
    if (window.txAuth && window.txAuth.toast) window.txAuth.toast(msg, 'warn');
    else console.warn(msg);
  }

  function close() {
    const m = document.getElementById('paywallModal');
    if (m) m.style.display = 'none';
    document.body.style.overflow = '';
  }

  global.txPaywall = { open, close };
})(window);
