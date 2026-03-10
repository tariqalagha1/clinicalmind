"""
API Key Management Routes
All endpoints require X-Admin-Secret header.
Only you (the SaaS owner) call these — hospitals never see this.
"""
import os
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel

from .database import (
    get_engine, get_session_maker, Tenant, APIKey, KeyAuditLog, 
    make_key, hash_only, PLAN_PERMISSIONS
)

router = APIRouter(prefix="/admin/keys", tags=["API Key Management"])
ADMIN_SECRET = os.getenv("ADMIN_SECRET", "change-me")

# Database session dependency
engine = get_engine(os.getenv("DATABASE_URL", "postgresql://clinicalmind:clinicalmind@localhost/clinicalmind"))
SessionLocal = get_session_maker(engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def admin_only(x_admin_secret: str = Header(...)):
    if x_admin_secret != ADMIN_SECRET:
        raise HTTPException(403, "Invalid admin secret")


class CreateTenantIn(BaseModel):
    name: str
    name_ar: Optional[str] = None
    slug: str
    plan: str = "starter"
    notes: Optional[str] = None


class CreateKeyIn(BaseModel):
    tenant_id: str
    label: str
    expires_days: Optional[int] = None
    custom_permissions: Optional[list] = None


class RevokeKeyIn(BaseModel):
    key_id: str
    reason: Optional[str] = None


@router.post("/tenants")
def create_tenant(body: CreateTenantIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    if db.query(Tenant).filter(Tenant.slug == body.slug).first():
        raise HTTPException(409, f"Slug '{body.slug}' already exists")
    t = Tenant(name=body.name, name_ar=body.name_ar, slug=body.slug, plan=body.plan, notes=body.notes)
    db.add(t)
    db.commit()
    db.refresh(t)
    return {"tenant_id": t.id, "name": t.name, "slug": t.slug, "plan": t.plan, "created_at": str(t.created_at)}


@router.get("/tenants")
def list_tenants(db: Session = Depends(get_db), _=Depends(admin_only)):
    tenants = db.query(Tenant).order_by(Tenant.created_at.desc()).all()
    result = []
    for t in tenants:
        active_keys = db.query(func.count(APIKey.id)).filter(APIKey.tenant_id == t.id, APIKey.is_active == True).scalar()
        result.append({"tenant_id": t.id, "name": t.name, "name_ar": t.name_ar, "slug": t.slug, "plan": t.plan, "is_active": t.is_active, "active_keys": active_keys, "created_at": str(t.created_at)})
    return result


@router.patch("/tenants/{tenant_id}/plan")
def change_plan(tenant_id: str, new_plan: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    if new_plan not in PLAN_PERMISSIONS:
        raise HTTPException(400, f"Plan must be one of: {list(PLAN_PERMISSIONS)}")
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(404, "Tenant not found")
    t.plan = new_plan
    db.commit()
    return {"tenant_id": tenant_id, "new_plan": new_plan, "permissions": PLAN_PERMISSIONS[new_plan]}


@router.patch("/tenants/{tenant_id}/suspend")
def suspend_tenant(tenant_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(404, "Tenant not found")
    t.is_active = False
    db.query(APIKey).filter(APIKey.tenant_id == tenant_id).update({"is_active": False})
    db.commit()
    return {"status": "suspended", "tenant_id": tenant_id}


@router.post("/generate")
def generate_key(body: CreateKeyIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    tenant = db.query(Tenant).filter(Tenant.id == body.tenant_id, Tenant.is_active == True).first()
    if not tenant:
        raise HTTPException(404, "Tenant not found or suspended")
    permissions = body.custom_permissions or PLAN_PERMISSIONS.get(tenant.plan, ["read"])
    expires_at  = datetime.utcnow() + timedelta(days=body.expires_days) if body.expires_days else None
    raw_key, key_hash, key_prefix = make_key(tenant.slug)
    key = APIKey(tenant_id=tenant.id, key_hash=key_hash, key_prefix=key_prefix, label=body.label, permissions=permissions, expires_at=expires_at)
    db.add(key)
    db.add(KeyAuditLog(key_id=key.id, tenant_id=tenant.id, action="key_created", detail=f"Label: {body.label} | Plan: {tenant.plan}"))
    db.commit()
    return {
        "key_id": key.id, "tenant_id": tenant.id, "tenant_name": tenant.name,
        "label": key.label, "key_prefix": key_prefix, "raw_key": raw_key,
        "permissions": permissions, "expires_at": str(expires_at) if expires_at else "never",
        "warning": "Store this key securely — it will NOT be shown again."
    }


@router.get("/list/{tenant_id}")
def list_keys(tenant_id: str, db: Session = Depends(get_db), _=Depends(admin_only)):
    keys = db.query(APIKey).filter(APIKey.tenant_id == tenant_id).all()
    return [{"key_id": k.id, "label": k.label, "key_prefix": k.key_prefix, "permissions": k.permissions, "is_active": k.is_active, "calls_total": k.calls_total, "last_used_at": str(k.last_used_at) if k.last_used_at else "never", "expires_at": str(k.expires_at) if k.expires_at else "never", "created_at": str(k.created_at)} for k in keys]


@router.post("/revoke")
def revoke_key(body: RevokeKeyIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    key = db.query(APIKey).filter(APIKey.id == body.key_id).first()
    if not key:
        raise HTTPException(404, "Key not found")
    key.is_active = False
    db.add(KeyAuditLog(key_id=key.id, tenant_id=key.tenant_id, action="key_revoked", detail=body.reason or "No reason provided"))
    db.commit()
    return {"status": "revoked", "key_id": body.key_id, "key_prefix": key.key_prefix}


@router.get("/audit/{tenant_id}")
def audit_log(tenant_id: str, limit: int = 50, db: Session = Depends(get_db), _=Depends(admin_only)):
    logs = db.query(KeyAuditLog).filter(KeyAuditLog.tenant_id == tenant_id).order_by(KeyAuditLog.timestamp.desc()).limit(limit).all()
    return [{"action": l.action, "detail": l.detail, "timestamp": str(l.timestamp)} for l in logs]


# ── Key validator — used by your clinical agent routes ────────────
def validate_api_key(x_api_key: str = Header(...), db: Session = Depends(get_db)) -> dict:
    """
    Add this as a Depends() to any agent route you want key-protected.
    Returns the resolved tenant context.
    """
    key = db.query(APIKey).filter(APIKey.key_hash == hash_only(x_api_key), APIKey.is_active == True).first()
    if not key:
        raise HTTPException(401, "Invalid or revoked API key")
    if key.expires_at and key.expires_at < datetime.utcnow():
        raise HTTPException(401, "API key has expired")
    tenant = db.query(Tenant).filter(Tenant.id == key.tenant_id, Tenant.is_active == True).first()
    if not tenant:
        raise HTTPException(403, "Hospital account is suspended")
    key.last_used_at = datetime.utcnow()
    key.calls_total  = (key.calls_total or 0) + 1
    db.commit()
    return {"tenant_id": tenant.id, "tenant_name": tenant.name, "plan": tenant.plan, "permissions": key.permissions, "key_id": key.id}
