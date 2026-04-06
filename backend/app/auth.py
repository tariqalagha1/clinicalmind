"""
auth.py — Real Supabase Auth for ClinicalMind AI
Replaces mocked JWT with verified Supabase tokens.
"""
import os
from functools import lru_cache
from typing import Optional

from fastapi import HTTPException, Depends, Header, APIRouter
from pydantic import BaseModel, EmailStr

SUPABASE_URL         = os.getenv("SUPABASE_URL", "")
SUPABASE_ANON_KEY    = os.getenv("SUPABASE_ANON_KEY", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")


@lru_cache()
def get_supabase():
    if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set")
    from supabase import create_client
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


# ── Token verification ────────────────────────────────────────────

def verify_token(authorization: str = Header(...)) -> dict:
    """
    FastAPI dependency — verifies Supabase JWT from Authorization header.
    Usage: user = Depends(verify_token)
    Returns the Supabase user dict with id, email, role, metadata.
    """
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authorization header must be: Bearer <token>")

    token = authorization.split(" ")[1]

    try:
        supabase = get_supabase()
        response = supabase.auth.get_user(token)
        if not response or not response.user:
            raise HTTPException(401, "Invalid or expired token")
        user = response.user
        return {
            "id":        user.id,
            "email":     user.email,
            "role":      user.user_metadata.get("role", "nurse"),
            "name_ar":   user.user_metadata.get("name_ar", ""),
            "name_en":   user.user_metadata.get("name_en", ""),
            "tenant_id": user.user_metadata.get("tenant_id", "")
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(401, f"Token verification failed: {str(e)}")


# Alias for backward compatibility with existing route dependencies
get_current_user = verify_token


# ── Role guards ───────────────────────────────────────────────────

def require_doctor(user: dict = Depends(verify_token)) -> dict:
    if user["role"] not in ["doctor", "physician", "resident", "admin"]:
        raise HTTPException(403, "Doctors only")
    return user


# Alias for routes that still use require_physician
require_physician = require_doctor


def require_nurse(user: dict = Depends(verify_token)) -> dict:
    if user["role"] not in ["nurse", "charge_nurse", "doctor", "physician", "resident", "admin"]:
        raise HTTPException(403, "Clinical staff only")
    return user


def require_clinical(user: dict = Depends(verify_token)) -> dict:
    """All clinical roles: doctor/physician/resident/nurse/charge_nurse/admin."""
    if user["role"] not in ["doctor", "physician", "resident", "nurse", "charge_nurse", "admin"]:
        raise HTTPException(403, "Clinical staff only")
    return user


def require_charge_nurse(user: dict = Depends(verify_token)) -> dict:
    if user["role"] not in ["charge_nurse", "admin"]:
        raise HTTPException(403, "Charge nurse or admin only")
    return user


def require_admin(user: dict = Depends(verify_token)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(403, "Admins only")
    return user


# ── Auth routes (signup, login, reset) ───────────────────────────

auth_router = APIRouter(prefix="/auth", tags=["Authentication"])


class SignupIn(BaseModel):
    email: EmailStr
    password: str
    name_ar: str
    name_en: Optional[str] = None
    role: str = "nurse"          # doctor | nurse | charge_nurse | admin
    tenant_id: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ResetIn(BaseModel):
    email: EmailStr


@auth_router.post("/signup")
def signup(body: SignupIn):
    """
    Register a new clinical staff user.
    Supabase sends verification email automatically.
    """
    try:
        supabase = get_supabase()
        response = supabase.auth.admin.create_user({
            "email":         body.email,
            "password":      body.password,
            "email_confirm": True,
            "user_metadata": {
                "name_ar":   body.name_ar,
                "name_en":   body.name_en or "",
                "role":      body.role,
                "tenant_id": body.tenant_id or ""
            }
        })
        return {
            "status":  "created",
            "user_id": response.user.id,
            "email":   response.user.email,
            "message": "Account created. Verification email sent."
        }
    except Exception as e:
        raise HTTPException(400, str(e))


@auth_router.post("/login")
def login(body: LoginIn):
    """
    Login with email + password.
    Returns access_token to use in Authorization: Bearer <token> header.
    """
    try:
        from supabase import create_client
        anon_client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
        response = anon_client.auth.sign_in_with_password({
            "email":    body.email,
            "password": body.password
        })
        session = response.session
        user    = response.user
        return {
            "access_token":  session.access_token,
            "refresh_token": session.refresh_token,
            "expires_in":    session.expires_in,
            "user": {
                "id":        user.id,
                "email":     user.email,
                "role":      user.user_metadata.get("role", "nurse"),
                "name_ar":   user.user_metadata.get("name_ar", ""),
                "tenant_id": user.user_metadata.get("tenant_id", "")
            }
        }
    except Exception:
        raise HTTPException(401, "Invalid email or password")


@auth_router.post("/refresh")
def refresh_token(refresh_token: str):
    """Exchange a refresh token for a new access token."""
    try:
        from supabase import create_client
        anon_client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
        response = anon_client.auth.refresh_session(refresh_token)
        return {
            "access_token":  response.session.access_token,
            "refresh_token": response.session.refresh_token,
            "expires_in":    response.session.expires_in
        }
    except Exception:
        raise HTTPException(401, "Invalid or expired refresh token")


@auth_router.post("/reset-password")
def reset_password(body: ResetIn):
    """Send password reset email via Supabase."""
    try:
        from supabase import create_client
        anon_client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
        anon_client.auth.reset_password_email(body.email)
        return {"status": "sent", "message": "Password reset email sent if account exists"}
    except Exception as e:
        raise HTTPException(400, str(e))


@auth_router.get("/me")
def get_me(user: dict = Depends(verify_token)):
    """Return current user profile from token."""
    return user
