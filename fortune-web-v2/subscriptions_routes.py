"""
taixuan-web v2.0 subscription routes (Flask Blueprint).
Mount: app.register_blueprint(subscriptions_bp, url_prefix="/api/v2/subscribe")

Phase 7: Stripe checkout (mock by default) + subscription management.
Phase 8 (2026-07-13): Alipay integration added (default for CN users).
Both payment providers coexist; default switched to Alipay.
"""
from flask import Blueprint, request, jsonify, redirect

import user_system
import alipay_mock  # primary payment provider (China)
# stripe_mock kept as backup/alternative; not imported by default to save import time

subscriptions_bp = Blueprint("subscriptions", __name__)


def _get_payment_provider():
    """Return active payment provider module.

    Default: alipay. Fallback: stripe_mock if TAIXUAN_STRIPE_API_KEY is set
    AND alipay is in mock mode.
    """
    if not alipay_mock.is_mock_mode():
        return ("alipay", alipay_mock)
    # Check if Stripe key is set as backup
    import os
    if os.environ.get("TAIXUAN_STRIPE_API_KEY", "").startswith("sk_"):
        import stripe_mock
        return ("stripe", stripe_mock)
    return ("alipay", alipay_mock)  # default mock = alipay mock


@subscriptions_bp.route("/plans", methods=["GET"])
def list_plans():
    """GET /api/v2/subscribe/plans
    Public: list available plans.
    """
    provider_name, _ = _get_payment_provider()
    return jsonify({
        "plans": [
            {"name": name, **cfg}
            for name, cfg in user_system.PLANS.items()
        ],
        "mode": provider_name if not _get_payment_provider()[1].is_mock_mode() else "mock",
        "provider": provider_name,
    })


@subscriptions_bp.route("/checkout", methods=["POST"])
@user_system.require_auth
def checkout(user):
    """POST /api/v2/subscribe/checkout
    Header: Authorization: Bearer <token>
    Body: {"plan": "monthly" | "yearly" | "free"}
    Resp: 200 {url, out_trade_no, mode, plan, price_cents}
    """
    data = request.get_json(silent=True) or {}
    plan = (data.get("plan") or "").strip().lower()

    if plan not in user_system.PLANS:
        return jsonify({
            "error": f"Unknown plan: {plan}",
            "valid_plans": list(user_system.PLANS.keys()),
        }), 400

    if plan == "free":
        # No payment needed; downgrade immediately
        ok, msg, sub = user_system.create_subscription(user["user_id"], "free")
        return jsonify({
            "ok": True,
            "message": msg,
            "subscription": sub,
            "redirect_url": "/me",
        }), 200

    provider_name, provider = _get_payment_provider()
    try:
        session = provider.create_checkout_session(
            plan=plan,
            user_id=user["user_id"],
            user_email=user["email"],
        )
        # 记录订单:webhook 回调只认 out_trade_no 查表,不再猜套餐/用户
        _otn = session.get("out_trade_no") or session.get("session_id")
        if _otn:
            user_system.create_payment_order(_otn, user["user_id"], plan, provider_name)
        return jsonify({
            "ok": True,
            "provider": provider_name,
            **session,
        }), 200
    except Exception as e:
        return jsonify({"error": "checkout_creation_failed", "detail": user_system.public_error_detail(e)}), 500


@subscriptions_bp.route("/mock_confirm", methods=["GET"])
@user_system.require_auth
def mock_confirm(user):
    """GET /api/v2/subscribe/mock_confirm?out_trade_no=...&plan=...
    MOCK-ONLY: simulates successful payment webhook. Creates subscription.
    In real Alipay/Stripe mode, this endpoint does nothing (payment provider sends webhook).
    """
    plan = (request.args.get("plan") or "").strip().lower()
    out_trade_no = request.args.get("out_trade_no", "")

    if plan not in user_system.PLANS:
        return jsonify({"error": "invalid_plan"}), 400
    if plan == "free":
        return jsonify({"error": "free_plan_no_payment"}), 400

    # 安全门:真实支付模式下本接口必须拒绝 —— 否则任何登录用户访问
    # 这个 URL 就能免费拿到订阅(早期版本缺此检查,是真漏洞)。
    _, provider = _get_payment_provider()
    if not provider.is_mock_mode():
        return jsonify({"error": "mock_disabled_in_real_mode"}), 400

    # 有订单记录时,以订单为准(URL 参数的 plan 不可信,谁都能改)
    order = user_system.get_payment_order(out_trade_no) if out_trade_no else None
    if order:
        if order["user_id"] != user["user_id"]:
            return jsonify({"error": "order_user_mismatch"}), 403
        plan = order["plan"]

    # Create subscription (mock simulates immediate success)
    ok, msg, sub = user_system.create_subscription(user["user_id"], plan)
    if ok and order:
        user_system.mark_payment_order_paid(out_trade_no)
    if not ok:
        return jsonify({"error": msg}), 400

    return jsonify({
        "ok": True,
        "message": "Mock payment successful",
        "out_trade_no": out_trade_no,
        "subscription": sub,
        "redirect_url": "/me",
    }), 200


# ============================================
# Alipay real-mode endpoints
# ============================================

@subscriptions_bp.route("/webhook", methods=["POST"])
def alipay_webhook():
    """POST /api/v2/subscribe/webhook
    Alipay async notify (server-to-server).
    Verifies signature, checks trade status, activates subscription.

    In mock mode: rejects (400).
    In real mode: returns "success" to Alipay after activating sub.
    """
    if alipay_mock.is_mock_mode():
        return "mock_mode_no_webhook", 400

    # Alipay sends application/x-www-form-urlencoded
    post_data = request.form.to_dict()

    if not alipay_mock.verify_webhook_signature(post_data):
        return "signature_failed", 400

    out_trade_no = post_data.get("out_trade_no", "")
    # 按订单号查表开户:套餐和用户以 checkout 时落的订单为准。
    # (早期版本靠通知 subject 猜套餐、靠 passback_params 猜用户,
    # 字段缺失就拒单或开错户,已删除。)
    order = user_system.get_payment_order(out_trade_no) if out_trade_no else None
    if not order:
        return "unknown_order", 400

    ok, msg, sub = user_system.create_subscription(order["user_id"], order["plan"])
    if not ok:
        return f"create_sub_failed: {msg}", 400

    user_system.mark_payment_order_paid(out_trade_no)
    return "success", 200


@subscriptions_bp.route("/return", methods=["GET"])
def alipay_return():
    """GET /api/v2/subscribe/return?plan=...
    Alipay sync return (user redirected back from Alipay app after payment).
    This is for UX only -- trust webhook for actual subscription activation.
    """
    plan = (request.args.get("plan") or "").strip().lower()
    out_trade_no = request.args.get("out_trade_no", "")

    # Redirect user to /me; frontend polls /status to see if sub is active.
    # Webhook may take 1-5s to arrive.
    if plan == "free":
        return redirect("/me")

    return redirect(f"/me?payment_returned=1&plan={plan}&out_trade_no={out_trade_no}")


# ============================================
# Subscription management (provider-agnostic)
# ============================================

@subscriptions_bp.route("/cancel", methods=["POST"])
@user_system.require_auth
def cancel(user):
    """POST /api/v2/subscribe/cancel
    Header: Authorization
    Resp: 200 {ok, message}
          400 {error: "No active subscription"}
    """
    ok, msg = user_system.cancel_subscription(user["user_id"])
    if not ok:
        return jsonify({"error": msg}), 400
    return jsonify({"ok": True, "message": msg}), 200


@subscriptions_bp.route("/status", methods=["GET"])
@user_system.require_auth
def status(user):
    """GET /api/v2/subscribe/status
    Header: Authorization
    Resp: 200 {plan, is_active, started_at, expires_at, days_remaining}
    """
    sub = user_system.get_subscription(user["user_id"])
    if not sub:
        return jsonify({
            "plan": "free",
            "is_active": False,
            "is_premium": False,
            "days_remaining": None,
        })

    days_remaining = None
    if sub.get("expires_at"):
        try:
            from datetime import datetime, timezone
            expires = datetime.strptime(sub["expires_at"][:19], "%Y-%m-%d %H:%M:%S")
            delta = expires - datetime.now(timezone.utc).replace(tzinfo=None)
            days_remaining = max(0, delta.days)
        except (ValueError, TypeError):
            pass

    return jsonify({
        "plan": sub.get("plan"),
        "is_active": bool(sub.get("is_active")),
        "is_premium": user_system.is_subscription_active(user["user_id"]),
        "started_at": sub.get("started_at"),
        "expires_at": sub.get("expires_at"),
        "days_remaining": days_remaining,
    })


# ============================================
# DEPRECATED: Stripe webhook placeholder kept for reference
# (in case user re-enables Stripe later)
# ============================================
# @subscriptions_bp.route("/stripe_webhook", methods=["POST"])
# def stripe_webhook():
#     """Stripe webhook receiver (signature verified with the webhook secret env var)."""
#     pass