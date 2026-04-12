"""
Admin Advanced API Routes — DB-backed
Additional endpoints for key lifecycle management and global stats.
All endpoints require X-Admin-Secret header.
Prefix /admin avoids route conflicts with key_routes.py (/admin/keys).
"""
import os
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field

from .database import (
    Tenant, APIKey, KeyAuditLog,
    make_key, PLAN_PERMISSIONS
)
from .key_routes import admin_only, get_db

router = APIRouter(prefix="/admin", tags=["Admin Management"])


class ExtendExpiryIn(BaseModel):
    additional_days: int = Field(ge=1, le=365)


# ── Global Stats ──────────────────────────────────────────────────

@router.get("/stats")
def global_stats(db: Session = Depends(get_db), _=Depends(admin_only)):
    """Dashboard overview: tenant counts, key counts, total API calls, plan breakdown."""
    total_tenants  = db.query(func.count(Tenant.id)).scalar() or 0
    active_tenants = db.query(func.count(Tenant.id)).filter(Tenant.is_active == True).scalar() or 0
    total_keys     = db.query(func.count(APIKey.id)).scalar() or 0
    active_keys    = db.query(func.count(APIKey.id)).filter(APIKey.is_active == True).scalar() or 0
    total_calls    = db.query(func.sum(APIKey.calls_total)).scalar() or 0

    plan_breakdown = {
        plan: db.query(func.count(Tenant.id))
                .filter(Tenant.plan == plan, Tenant.is_active == True)
                .scalar() or 0
        for plan in PLAN_PERMISSIONS
    }

    return {
        "total_tenants":   total_tenants,
        "active_tenants":  active_tenants,
        "total_keys":      total_keys,
        "active_keys":     active_keys,
        "total_api_calls": total_calls,
        "plan_breakdown":  plan_breakdown,
    }


# ── Tenant reactivation (suspend is in key_routes.py) ────────────

@router.patch("/tenants/{tenant_id}/reactivate")
def reactivate_tenant(tenant_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(404, "Tenant not found")
    t.is_active = True
    db.commit()
    return {"status": "active", "tenant_id": tenant_id}


# ── Key detail ────────────────────────────────────────────────────

@router.get("/keys/{key_id}")
def get_key_detail(key_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    key = db.query(APIKey).filter(APIKey.id == key_id).first()
    if not key:
        raise HTTPException(404, "Key not found")
    return {
        "key_id":           key.id,
        "tenant_id":        key.tenant_id,
        "label":            key.label,
        "key_prefix":       key.key_prefix,
        "permissions":      key.permissions,
        "is_active":        key.is_active,
        "calls_total":      key.calls_total,
        "rate_limit_per_min": key.rate_limit_per_min,
        "last_used_at":     str(key.last_used_at) if key.last_used_at else None,
        "expires_at":       str(key.expires_at) if key.expires_at else None,
        "created_at":       str(key.created_at),
    }


# ── Key lifecycle ─────────────────────────────────────────────────

@router.post("/keys/{key_id}/rotate")
def rotate_key(key_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    """Deactivate old key, generate replacement inheriting same settings."""
    old = db.query(APIKey).filter(APIKey.id == key_id, APIKey.is_active == True).first()
    if not old:
        raise HTTPException(404, "Active key not found")
    tenant = db.query(Tenant).filter(Tenant.id == old.tenant_id).first()
    slug = tenant.slug if tenant else "unknown"
    raw_key, key_hash, key_prefix = make_key(slug)
    new = APIKey(
        tenant_id=old.tenant_id,
        key_hash=key_hash,
        key_prefix=key_prefix,
        label=f"{old.label} (rotated)",
        permissions=old.permissions,
        expires_at=old.expires_at,
        rate_limit_per_min=old.rate_limit_per_min,
    )
    old.is_active = False
    db.add(new)
    db.add(KeyAuditLog(key_id=old.id,  tenant_id=old.tenant_id,  action="key_rotated", detail=f"Replaced by new key"))
    db.add(KeyAuditLog(key_id=new.id,  tenant_id=new.tenant_id,  action="key_created", detail=f"Rotation of {key_id}"))
    db.commit()
    return {
        "status":        "rotated",
        "old_key_id":    key_id,
        "new_key_id":    new.id,
        "new_key_prefix": new.key_prefix,
        "raw_key":       raw_key,
        "warning":       "Store this key securely — it will NOT be shown again.",
    }


@router.post("/keys/{key_id}/suspend")
def suspend_key(key_id: str, reason: str = "", db: Session = Depends(get_db), _=Depends(admin_only)):
    """Temporarily suspend a key (can be reactivated)."""
    key = db.query(APIKey).filter(APIKey.id == key_id, APIKey.is_active == True).first()
    if not key:
        raise HTTPException(404, "Active key not found")
    key.is_active = False
    db.add(KeyAuditLog(key_id=key.id, tenant_id=key.tenant_id, action="key_suspended", detail=reason or "No reason given"))
    db.commit()
    return {"status": "suspended", "key_id": key_id}


@router.post("/keys/{key_id}/reactivate")
def reactivate_key(key_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    """Reactivate a suspended key (must not be expired)."""
    key = db.query(APIKey).filter(APIKey.id == key_id).first()
    if not key:
        raise HTTPException(404, "Key not found")
    if key.expires_at and key.expires_at < datetime.utcnow():
        raise HTTPException(400, "Cannot reactivate an expired key")
    key.is_active = True
    db.add(KeyAuditLog(key_id=key.id, tenant_id=key.tenant_id, action="key_reactivated", detail=""))
    db.commit()
    return {"status": "active", "key_id": key_id}


@router.post("/keys/{key_id}/extend-expiry")
def extend_expiry(key_id: str, body: ExtendExpiryIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    """Extend expiry from current expiry date (or now if already expired)."""
    key = db.query(APIKey).filter(APIKey.id == key_id).first()
    if not key:
        raise HTTPException(404, "Key not found")
    base = key.expires_at if (key.expires_at and key.expires_at > datetime.utcnow()) else datetime.utcnow()
    key.expires_at = base + timedelta(days=body.additional_days)
    db.add(KeyAuditLog(key_id=key.id, tenant_id=key.tenant_id, action="expiry_extended", detail=f"+{body.additional_days} days → {key.expires_at.date()}"))
    db.commit()
    return {"status": "extended", "key_id": key_id, "new_expires_at": str(key.expires_at)}
