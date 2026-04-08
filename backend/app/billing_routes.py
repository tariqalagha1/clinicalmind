"""
ClinicalMind AI — Stripe Billing Routes
Handles Checkout sessions, webhooks, Customer Portal, and subscription status.
"""
import os
from datetime import datetime, timezone
from typing import Optional

import stripe
from fastapi import APIRouter, Depends, HTTPException, Header, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .database import get_engine, get_session_maker, Tenant, PLAN_PERMISSIONS
from .auth import verify_token

# ── Stripe setup ──────────────────────────────────────────────────────────────
stripe.api_key = os.getenv("STRIPE_SECRET_KEY", "")
WEBHOOK_SECRET  = os.getenv("STRIPE_WEBHOOK_SECRET", "")
FRONTEND_URL    = os.getenv("FRONTEND_URL", "http://localhost:3000")

# Map Stripe Price IDs → internal plan names (set these in your .env)
PRICE_TO_PLAN: dict[str, str] = {
    os.getenv("STRIPE_STARTER_PRICE_ID",    ""): "starter",
    os.getenv("STRIPE_PRO_PRICE_ID",        ""): "pro",
    os.getenv("STRIPE_ENTERPRISE_PRICE_ID", ""): "enterprise",
}

# Map plan names → Stripe Price IDs (for Checkout)
PLAN_TO_PRICE: dict[str, str] = {v: k for k, v in PRICE_TO_PLAN.items() if k}

# ── DB session ────────────────────────────────────────────────────────────────
_engine       = get_engine(os.getenv("DATABASE_URL", "postgresql://clinicalmind:clinicalmind@localhost/clinicalmind"))
_SessionLocal = get_session_maker(_engine)

def get_db():
    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ── Router ────────────────────────────────────────────────────────────────────
router = APIRouter(prefix="/billing", tags=["Billing"])


# ── Schemas ───────────────────────────────────────────────────────────────────
class CheckoutIn(BaseModel):
    plan: str          # starter | pro | enterprise
    tenant_id: str


# ── Helpers ───────────────────────────────────────────────────────────────────
def _get_tenant_or_404(tenant_id: str, db: Session) -> Tenant:
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(404, "Tenant not found")
    return t


def _ensure_stripe_customer(tenant: Tenant, db: Session) -> str:
    """Create a Stripe customer for the tenant if one doesn't exist yet."""
    if tenant.stripe_customer_id:
        return tenant.stripe_customer_id
    customer = stripe.Customer.create(
        name=tenant.name,
        metadata={"tenant_id": tenant.id, "slug": tenant.slug},
    )
    tenant.stripe_customer_id = customer.id
    db.commit()
    return customer.id


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/checkout")
def create_checkout(
    body: CheckoutIn,
    user: dict = Depends(verify_token),
    db:   Session = Depends(get_db),
):
    """
    Create a Stripe Checkout session for the given plan.
    Returns {checkout_url} — redirect the user there.
    """
    if not stripe.api_key:
        raise HTTPException(503, "Stripe not configured — set STRIPE_SECRET_KEY")

    price_id = PLAN_TO_PRICE.get(body.plan)
    if not price_id:
        raise HTTPException(400, f"Unknown plan '{body.plan}' or price ID not configured")

    tenant      = _get_tenant_or_404(body.tenant_id, db)
    customer_id = _ensure_stripe_customer(tenant, db)

    session = stripe.checkout.Session.create(
        customer=customer_id,
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=f"{FRONTEND_URL}/billing?success=1&session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{FRONTEND_URL}/billing?canceled=1",
        subscription_data={
            "trial_period_days": 14,
            "metadata": {"tenant_id": tenant.id, "plan": body.plan},
        },
        metadata={"tenant_id": tenant.id, "plan": body.plan},
        allow_promotion_codes=True,
    )

    return {"checkout_url": session.url, "session_id": session.id}


@router.get("/subscription/{tenant_id}")
def get_subscription(
    tenant_id: str,
    user: dict = Depends(verify_token),
    db:   Session = Depends(get_db),
):
    """Return current subscription status for a tenant."""
    tenant = _get_tenant_or_404(tenant_id, db)
    return {
        "tenant_id":             tenant.id,
        "plan":                  tenant.plan,
        "subscription_status":   tenant.subscription_status,
        "stripe_subscription_id": tenant.stripe_subscription_id,
        "current_period_end":    tenant.current_period_end.isoformat() if tenant.current_period_end else None,
        "trial_ends_at":         tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
        "permissions":           PLAN_PERMISSIONS.get(tenant.plan, []),
    }


@router.post("/portal")
def create_portal_session(
    tenant_id: str,
    user: dict = Depends(verify_token),
    db:   Session = Depends(get_db),
):
    """
    Create a Stripe Customer Portal session so the hospital can manage
    their subscription (upgrade, downgrade, cancel, update payment method).
    """
    if not stripe.api_key:
        raise HTTPException(503, "Stripe not configured")

    tenant = _get_tenant_or_404(tenant_id, db)
    if not tenant.stripe_customer_id:
        raise HTTPException(400, "No Stripe customer found — complete checkout first")

    session = stripe.billing_portal.Session.create(
        customer=tenant.stripe_customer_id,
        return_url=f"{FRONTEND_URL}/billing",
    )
    return {"portal_url": session.url}


@router.post("/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """
    Stripe webhook endpoint — receives subscription lifecycle events and
    keeps the Tenant table in sync.

    Configure in Stripe Dashboard → Webhooks → Add endpoint:
      URL: https://your-api.com/billing/webhook
      Events: checkout.session.completed, customer.subscription.updated,
              customer.subscription.deleted, invoice.payment_succeeded,
              invoice.payment_failed
    """
    payload    = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(payload, sig_header, WEBHOOK_SECRET)
    except stripe.error.SignatureVerificationError:
        raise HTTPException(400, "Invalid webhook signature")
    except Exception as e:
        raise HTTPException(400, f"Webhook error: {e}")

    _handle_event(event, db)
    return {"status": "ok"}


# ── Webhook event handlers ────────────────────────────────────────────────────

def _handle_event(event: dict, db: Session):
    etype = event["type"]
    data  = event["data"]["object"]

    if etype == "checkout.session.completed":
        _on_checkout_completed(data, db)

    elif etype in ("customer.subscription.updated", "customer.subscription.created"):
        _on_subscription_updated(data, db)

    elif etype == "customer.subscription.deleted":
        _on_subscription_deleted(data, db)

    elif etype == "invoice.payment_failed":
        _on_payment_failed(data, db)

    elif etype == "invoice.payment_succeeded":
        _on_payment_succeeded(data, db)


def _on_checkout_completed(session: dict, db: Session):
    tenant_id = session.get("metadata", {}).get("tenant_id")
    if not tenant_id:
        return

    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        return

    # Retrieve the subscription Stripe just created
    sub_id = session.get("subscription")
    if not sub_id:
        return

    sub = stripe.Subscription.retrieve(sub_id)
    _apply_subscription(tenant, sub, db)


def _on_subscription_updated(sub: dict, db: Session):
    tenant_id = sub.get("metadata", {}).get("tenant_id")
    if not tenant_id:
        # Try to find tenant by stripe_subscription_id
        tenant = db.query(Tenant).filter(Tenant.stripe_subscription_id == sub["id"]).first()
    else:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()

    if tenant:
        _apply_subscription(tenant, sub, db)


def _on_subscription_deleted(sub: dict, db: Session):
    tenant = db.query(Tenant).filter(Tenant.stripe_subscription_id == sub["id"]).first()
    if tenant:
        tenant.subscription_status   = "canceled"
        tenant.plan                  = "starter"  # downgrade to free tier
        tenant.stripe_subscription_id = None
        db.commit()


def _on_payment_failed(invoice: dict, db: Session):
    sub_id = invoice.get("subscription")
    if not sub_id:
        return
    tenant = db.query(Tenant).filter(Tenant.stripe_subscription_id == sub_id).first()
    if tenant:
        tenant.subscription_status = "past_due"
        db.commit()


def _on_payment_succeeded(invoice: dict, db: Session):
    sub_id = invoice.get("subscription")
    if not sub_id:
        return
    tenant = db.query(Tenant).filter(Tenant.stripe_subscription_id == sub_id).first()
    if tenant and tenant.subscription_status == "past_due":
        tenant.subscription_status = "active"
        db.commit()


def _apply_subscription(tenant: Tenant, sub: dict, db: Session):
    """Sync a Stripe subscription object onto a Tenant row."""
    # Determine plan from price ID
    items    = sub.get("items", {}).get("data", [])
    price_id = items[0]["price"]["id"] if items else ""
    plan     = PRICE_TO_PLAN.get(price_id, tenant.plan)

    # Map Stripe status → our status
    stripe_status = sub.get("status", "")
    status_map = {
        "trialing": "trialing",
        "active":   "active",
        "past_due": "past_due",
        "canceled": "canceled",
        "unpaid":   "past_due",
        "incomplete": "past_due",
    }
    status = status_map.get(stripe_status, "active")

    # Current period end
    period_end_ts = sub.get("current_period_end")
    period_end    = datetime.fromtimestamp(period_end_ts, tz=timezone.utc).replace(tzinfo=None) if period_end_ts else None

    # Trial end
    trial_end_ts = sub.get("trial_end")
    trial_end    = datetime.fromtimestamp(trial_end_ts, tz=timezone.utc).replace(tzinfo=None) if trial_end_ts else None

    tenant.plan                  = plan
    tenant.stripe_subscription_id = sub["id"]
    tenant.subscription_status   = status
    tenant.current_period_end    = period_end
    tenant.trial_ends_at         = trial_end
    db.commit()
