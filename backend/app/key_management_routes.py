"""
API Key Management Routes
Admin endpoints for managing API keys with advanced features
"""

from typing import Optional, Literal
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from .api_key_manager import (
    api_key_manager, 
    KeyType, 
    KeyStatus,
    APIKey
)
from .key_routes import admin_only as validate_admin

router = APIRouter(prefix="/admin/keys", tags=["API Key Management"])


# ============================================================================
# Request/Response Models
# ============================================================================

class GenerateKeyRequest(BaseModel):
    tenant_id: str
    label: str = ""
    key_type: Literal["permanent", "temporary", "rotating", "ephemeral"] = "permanent"
    expires_in_days: Optional[int] = None
    max_usage_limit: Optional[int] = None
    rate_limit_per_minute: int = 60
    auto_rotate: bool = False
    rotation_interval_hours: Optional[int] = None
    pool_size: Optional[int] = None


class GenerateCircularPoolRequest(BaseModel):
    tenant_id: str
    pool_size: int = Field(default=5, ge=2, le=10)
    rotation_interval_hours: int = Field(default=24, ge=1, le=168)
    expires_in_days: int = Field(default=30, ge=1, le=365)


class KeyResponse(BaseModel):
    id: str
    tenant_id: str
    key_prefix: str
    key_type: str
    status: str
    created_at: datetime
    expires_at: Optional[datetime]
    last_used_at: Optional[datetime]
    usage_count: int
    rate_limit_per_minute: int
    max_usage_limit: Optional[int]
    metadata: dict
    parent_key_id: Optional[str]
    is_valid: bool


class KeyWithRawKeyResponse(KeyResponse):
    raw_key: str  # Only shown once during generation


class KeyStatsResponse(BaseModel):
    total_keys: int
    active_keys: int
    expired_keys: int
    revoked_keys: int
    suspended_keys: int
    rotated_keys: int
    circular_pool_size: int
    total_usage: int
    keys_by_type: dict


class RevokeKeyRequest(BaseModel):
    reason: str = ""


class ExtendExpiryRequest(BaseModel):
    additional_days: int = Field(ge=1, le=365)


# ============================================================================
# Helper Functions
# ============================================================================

def key_to_response(key: APIKey, include_raw: bool = False, raw_key: str = None) -> dict:
    """Convert APIKey to response dict"""
    response = {
        "id": key.id,
        "tenant_id": key.tenant_id,
        "key_prefix": key.key_prefix,
        "key_type": key.key_type.value,
        "status": key.status.value,
        "created_at": key.created_at,
        "expires_at": key.expires_at,
        "last_used_at": key.last_used_at,
        "usage_count": key.usage_count,
        "rate_limit_per_minute": key.rate_limit_per_minute,
        "max_usage_limit": key.max_usage_limit,
        "metadata": key.metadata,
        "parent_key_id": key.parent_key_id,
        "is_valid": key.is_valid()
    }
    
    if include_raw and raw_key:
        response["raw_key"] = raw_key
    
    return response


# ============================================================================
# Routes
# ============================================================================

@router.post("/generate", response_model=KeyWithRawKeyResponse)
async def generate_api_key(
    request: GenerateKeyRequest,
    admin: dict = Depends(validate_admin)
):
    """
    Generate a new API key with advanced settings
    
    Key Types:
    - permanent: Never expires (unless specified)
    - temporary: Limited usage count, auto-expires after max uses
    - rotating: Part of circular pool, auto-rotates
    - ephemeral: Short-lived, auto-rotates frequently
    """
    try:
        # Build rotation policy if auto-rotate enabled
        rotation_policy = None
        if request.auto_rotate or request.key_type in ["rotating", "ephemeral"]:
            rotation_policy = {
                "auto_rotate": True,
                "rotation_interval_hours": request.rotation_interval_hours or 24,
                "pool_size": request.pool_size or 5
            }
        
        # Generate key
        key_data = api_key_manager.generate_key(
            tenant_id=request.tenant_id,
            key_type=KeyType(request.key_type),
            label=request.label,
            expires_in_days=request.expires_in_days,
            max_usage_limit=request.max_usage_limit,
            rate_limit_per_minute=request.rate_limit_per_minute,
            rotation_policy=rotation_policy
        )
        
        return key_to_response(
            key_data['key_obj'], 
            include_raw=True, 
            raw_key=key_data['raw_key']
        )
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate key: {str(e)}"
        )


@router.post("/generate-circular-pool")
async def generate_circular_pool(
    request: GenerateCircularPoolRequest,
    admin: dict = Depends(validate_admin)
):
    """
    Generate a circular pool of rotating API keys
    
    Returns multiple keys that rotate automatically.
    Each request uses the next key in the pool (circular fashion).
    """
    try:
        keys_data = api_key_manager.generate_circular_pool(
            tenant_id=request.tenant_id,
            pool_size=request.pool_size,
            rotation_interval_hours=request.rotation_interval_hours,
            expires_in_days=request.expires_in_days
        )
        
        return {
            "message": f"Generated {len(keys_data)} keys in circular pool",
            "pool_size": request.pool_size,
            "rotation_interval_hours": request.rotation_interval_hours,
            "keys": [
                key_to_response(
                    kd['key_obj'], 
                    include_raw=True, 
                    raw_key=kd['raw_key']
                )
                for kd in keys_data
            ]
        }
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate circular pool: {str(e)}"
        )


@router.get("/tenant/{tenant_id}", response_model=list[KeyResponse])
async def get_tenant_keys(
    tenant_id: str,
    include_expired: bool = False,
    admin: dict = Depends(validate_admin)
):
    """Get all API keys for a tenant"""
    keys = api_key_manager.get_tenant_keys(tenant_id, include_expired)
    return [key_to_response(k) for k in keys]


@router.get("/stats/{tenant_id}", response_model=KeyStatsResponse)
async def get_key_stats(
    tenant_id: str,
    admin: dict = Depends(validate_admin)
):
    """Get API key statistics for a tenant"""
    return api_key_manager.get_key_stats(tenant_id)


@router.post("/{key_id}/revoke")
async def revoke_key(
    key_id: str,
    request: RevokeKeyRequest,
    admin: dict = Depends(validate_admin)
):
    """Revoke an API key (permanent deactivation)"""
    success = api_key_manager.revoke_key(key_id, request.reason)
    
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found"
        )
    
    return {"message": "Key revoked successfully", "key_id": key_id}


@router.post("/{key_id}/rotate")
async def rotate_key(
    key_id: str,
    admin: dict = Depends(validate_admin)
):
    """
    Manually rotate a key
    
    Generates a new key and marks the old one as rotated.
    The new key inherits settings from the old key.
    """
    new_key_data = api_key_manager.rotate_key(key_id)
    
    if not new_key_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found"
        )
    
    return {
        "message": "Key rotated successfully",
        "old_key_id": key_id,
        "new_key": key_to_response(
            new_key_data['key_obj'],
            include_raw=True,
            raw_key=new_key_data['raw_key']
        )
    }


@router.post("/{key_id}/suspend")
async def suspend_key(
    key_id: str,
    reason: str = "",
    admin: dict = Depends(validate_admin)
):
    """Temporarily suspend a key (can be reactivated)"""
    success = api_key_manager.suspend_key(key_id, reason)
    
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found or already suspended/expired"
        )
    
    return {"message": "Key suspended successfully", "key_id": key_id}


@router.post("/{key_id}/reactivate")
async def reactivate_key(
    key_id: str,
    admin: dict = Depends(validate_admin)
):
    """Reactivate a suspended key"""
    success = api_key_manager.reactivate_key(key_id)
    
    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Key not found, not suspended, or expired"
        )
    
    return {"message": "Key reactivated successfully", "key_id": key_id}


@router.post("/{key_id}/extend-expiry")
async def extend_key_expiry(
    key_id: str,
    request: ExtendExpiryRequest,
    admin: dict = Depends(validate_admin)
):
    """Extend the expiry date of a key"""
    success = api_key_manager.extend_expiry(key_id, request.additional_days)
    
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found"
        )
    
    return {
        "message": f"Key expiry extended by {request.additional_days} days",
        "key_id": key_id
    }


@router.get("/{key_id}", response_model=KeyResponse)
async def get_key_details(
    key_id: str,
    admin: dict = Depends(validate_admin)
):
    """Get detailed information about a specific key"""
    key = api_key_manager.keys_by_id.get(key_id)
    
    if not key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found"
        )
    
    return key_to_response(key)


@router.get("/{key_id}/usage-history")
async def get_key_usage_history(
    key_id: str,
    admin: dict = Depends(validate_admin)
):
    """Get usage history for a key"""
    key = api_key_manager.keys_by_id.get(key_id)
    
    if not key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Key not found"
        )
    
    return {
        "key_id": key_id,
        "usage_count": key.usage_count,
        "last_used_at": key.last_used_at,
        "created_at": key.created_at,
        "metadata": key.metadata
    }
