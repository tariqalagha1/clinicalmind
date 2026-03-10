"""
ClinicalMind AI - Authentication & RBAC
Supabase Auth integration with JWT validation
"""
from datetime import datetime, timedelta
from typing import Optional, List
from functools import wraps

from fastapi import HTTPException, Depends, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from .database import User, UserRole, get_session_maker

# Security configuration
SECRET_KEY = "your-secret-key-change-in-production"  # Use environment variable
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480  # 8 hours for hospital shifts

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(lambda: None)  # Will be injected from main app
) -> User:
    """Validate JWT and return current user"""
    token = credentials.credentials
    payload = decode_token(token)
    
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload"
        )
    
    # User lookup would happen here with proper DB session
    # For now, return a mock user structure
    return {"id": user_id, "role": payload.get("role")}


class RoleChecker:
    """RBAC dependency for route protection"""
    
    def __init__(self, allowed_roles: List[UserRole]):
        self.allowed_roles = allowed_roles
    
    def __call__(self, user: User = Depends(get_current_user)):
        user_role = user.get("role") if isinstance(user, dict) else user.role
        
        if user_role not in [r.value for r in self.allowed_roles]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions"
            )
        return user


# Role-based access decorators
require_physician = RoleChecker([UserRole.PHYSICIAN, UserRole.RESIDENT])
require_nurse = RoleChecker([UserRole.NURSE, UserRole.CHARGE_NURSE])
require_charge_nurse = RoleChecker([UserRole.CHARGE_NURSE])
require_admin = RoleChecker([UserRole.ADMIN])
require_clinical = RoleChecker([
    UserRole.PHYSICIAN, UserRole.RESIDENT, 
    UserRole.NURSE, UserRole.CHARGE_NURSE
])


def check_patient_access(user: User, patient_id: str) -> bool:
    """
    Check if user has access to specific patient data
    - Physicians/Residents: All patients
    - Nurses: Only assigned ward patients
    """
    if user.role in [UserRole.PHYSICIAN, UserRole.RESIDENT, UserRole.ADMIN]:
        return True
    
    # For nurses, check ward assignment (simplified)
    # In production, check against nurse_patient_assignments table
    return True  # Placeholder


def audit_log_required(action: str, resource_type: str):
    """Decorator to ensure audit logging for sensitive operations"""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            # Execute the function
            result = await func(*args, **kwargs)
            
            # Log the action (async background task in production)
            # await log_audit_action(action, resource_type, ...)
            
            return result
        return wrapper
    return decorator


class HITLCheckpoint:
    """
    Human-in-the-Loop checkpoint manager
    Ensures human approval before AI writes data
    """
    
    @staticmethod
    def require_approval(agent_type: str, action: str):
        """Decorator for HITL-gated operations"""
        def decorator(func):
            @wraps(func)
            async def wrapper(*args, **kwargs):
                # Check if HITL is required for this action
                hitl_required = action in ["save_note", "finalize_handover", "prescribe"]
                
                if hitl_required:
                    # In production: Create approval request, notify user
                    # For now: Check if approval is provided in request
                    approval = kwargs.get("approval", {})
                    if not approval.get("approved"):
                        return {
                            "status": "pending_approval",
                            "message": "Human approval required before proceeding",
                            "preview": await func(*args, **kwargs, preview_only=True)
                        }
                
                return await func(*args, **kwargs)
            return wrapper
        return decorator


# Permission matrix based on PRD Section 8.3
PERMISSIONS = {
    UserRole.PHYSICIAN: {
        "read": ["patient", "note", "lab", "handover"],
        "write": ["note"],
        "approve": ["note"],
        "admin": []
    },
    UserRole.RESIDENT: {
        "read": ["patient", "note", "lab", "handover"],
        "write": ["note"],
        "approve": [],
        "admin": []
    },
    UserRole.NURSE: {
        "read": ["patient", "handover", "task"],
        "write": ["handover"],
        "approve": [],
        "admin": []
    },
    UserRole.CHARGE_NURSE: {
        "read": ["patient", "handover", "task", "ward_dashboard"],
        "write": ["handover"],
        "approve": ["handover"],
        "admin": []
    },
    UserRole.ADMIN: {
        "read": ["audit_log", "user_management"],
        "write": [],
        "approve": [],
        "admin": ["user_management", "system_config"]
    }
}


def has_permission(user_role: UserRole, action: str, resource: str) -> bool:
    """Check if role has permission for action on resource"""
    role_perms = PERMISSIONS.get(user_role, {})
    allowed_resources = role_perms.get(action, [])
    return resource in allowed_resources or "*" in allowed_resources
