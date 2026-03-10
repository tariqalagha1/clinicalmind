"""
ClinicalMind AI - Advanced API Key Management System
Features:
- Circular key generation (rotating pool of keys)
- Expiry time management
- Temporary keys (one-time use)
- Key rotation policies
- Rate limiting per key
- Key revocation
"""

import secrets
import hashlib
import uuid
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Literal
from enum import Enum
from dataclasses import dataclass, field
import threading
import time


class KeyType(str, Enum):
    PERMANENT = "permanent"
    TEMPORARY = "temporary"
    ROTATING = "rotating"
    EPHEMERAL = "ephemeral"  # Short-lived, auto-rotates


class KeyStatus(str, Enum):
    ACTIVE = "active"
    EXPIRED = "expired"
    REVOKED = "revoked"
    SUSPENDED = "suspended"
    ROTATED = "rotated"


@dataclass
class APIKey:
    """API Key data model"""
    id: str
    tenant_id: str
    key_hash: str
    key_prefix: str
    key_type: KeyType
    status: KeyStatus
    created_at: datetime
    expires_at: Optional[datetime]
    last_used_at: Optional[datetime]
    usage_count: int = 0
    rate_limit_per_minute: int = 60
    max_usage_limit: Optional[int] = None  # For temporary keys
    metadata: Dict = field(default_factory=dict)
    parent_key_id: Optional[str] = None  # For rotated keys
    rotation_policy: Optional[Dict] = None
    
    def is_expired(self) -> bool:
        if self.expires_at is None:
            return False
        return datetime.utcnow() > self.expires_at
    
    def is_valid(self) -> bool:
        if self.status != KeyStatus.ACTIVE:
            return False
        if self.is_expired():
            return False
        if self.max_usage_limit and self.usage_count >= self.max_usage_limit:
            return False
        return True


class CircularKeyPool:
    """
    Circular key pool for rotating API keys
    Maintains a pool of active keys and rotates them automatically
    """
    
    def __init__(self, pool_size: int = 5, rotation_interval_hours: int = 24):
        self.pool_size = pool_size
        self.rotation_interval = timedelta(hours=rotation_interval_hours)
        self.keys: List[APIKey] = []
        self.current_index = 0
        self.lock = threading.Lock()
        self.last_rotation = datetime.utcnow()
        
    def get_next_key(self) -> Optional[APIKey]:
        """Get the next key in the circular pool"""
        with self.lock:
            if not self.keys:
                return None
            
            # Check if rotation is needed
            if datetime.utcnow() - self.last_rotation > self.rotation_interval:
                self._rotate_keys()
            
            # Get next key in circular fashion
            key = self.keys[self.current_index]
            self.current_index = (self.current_index + 1) % len(self.keys)
            return key
    
    def _rotate_keys(self):
        """Rotate all keys in the pool"""
        from .api_key_manager import api_key_manager
        
        new_keys = []
        for old_key in self.keys:
            # Mark old key as rotated
            old_key.status = KeyStatus.ROTATED
            api_key_manager._update_key(old_key)
            
            # Generate new key
            new_key_data = api_key_manager.generate_key(
                tenant_id=old_key.tenant_id,
                key_type=KeyType.ROTATING,
                expires_in_days=old_key.rotation_policy.get('expires_in_days', 30) if old_key.rotation_policy else 30,
                rotation_policy=old_key.rotation_policy,
                parent_key_id=old_key.id
            )
            new_keys.append(new_key_data['key_obj'])
        
        self.keys = new_keys
        self.current_index = 0
        self.last_rotation = datetime.utcnow()
    
    def add_key(self, key: APIKey):
        """Add a key to the pool"""
        with self.lock:
            if len(self.keys) < self.pool_size:
                self.keys.append(key)
            else:
                # Replace oldest key
                self.keys[self.current_index] = key
    
    def remove_key(self, key_id: str):
        """Remove a key from the pool"""
        with self.lock:
            self.keys = [k for k in self.keys if k.id != key_id]
            if self.current_index >= len(self.keys):
                self.current_index = 0


class APIKeyManager:
    """
    Advanced API Key Manager
    Handles all aspects of API key lifecycle
    """
    
    def __init__(self):
        self.keys: Dict[str, APIKey] = {}  # key_hash -> APIKey
        self.keys_by_id: Dict[str, APIKey] = {}  # id -> APIKey
        self.keys_by_tenant: Dict[str, List[str]] = {}  # tenant_id -> [key_hashes]
        self.circular_pools: Dict[str, CircularKeyPool] = {}  # tenant_id -> CircularKeyPool
        self.lock = threading.Lock()
        
        # Start cleanup thread
        self.cleanup_thread = threading.Thread(target=self._cleanup_expired_keys, daemon=True)
        self.cleanup_thread.start()
    
    def generate_key(
        self,
        tenant_id: str,
        key_type: KeyType = KeyType.PERMANENT,
        label: str = "",
        expires_in_days: Optional[int] = None,
        max_usage_limit: Optional[int] = None,
        rate_limit_per_minute: int = 60,
        rotation_policy: Optional[Dict] = None,
        parent_key_id: Optional[str] = None,
        metadata: Optional[Dict] = None
    ) -> Dict:
        """
        Generate a new API key with specified settings
        
        Args:
            tenant_id: The tenant/hospital ID
            key_type: Type of key (permanent, temporary, rotating, ephemeral)
            label: Human-readable label for the key
            expires_in_days: Number of days until expiry (None for no expiry)
            max_usage_limit: Maximum number of uses (for temporary keys)
            rate_limit_per_minute: Rate limit per minute
            rotation_policy: Dict with rotation settings
            parent_key_id: ID of parent key (for rotated keys)
            metadata: Additional metadata
        
        Returns:
            Dict with raw_key (display once), key_obj, and key_hash
        """
        with self.lock:
            # Generate raw key
            raw_key = self._generate_raw_key(tenant_id)
            key_hash = self._hash_key(raw_key)
            key_prefix = raw_key[:20] + "..."
            
            # Calculate expiry
            expires_at = None
            if expires_in_days:
                expires_at = datetime.utcnow() + timedelta(days=expires_in_days)
            
            # Create key object
            key_obj = APIKey(
                id=str(uuid.uuid4()),
                tenant_id=tenant_id,
                key_hash=key_hash,
                key_prefix=key_prefix,
                key_type=key_type,
                status=KeyStatus.ACTIVE,
                created_at=datetime.utcnow(),
                expires_at=expires_at,
                last_used_at=None,
                usage_count=0,
                rate_limit_per_minute=rate_limit_per_minute,
                max_usage_limit=max_usage_limit,
                metadata=metadata or {"label": label},
                parent_key_id=parent_key_id,
                rotation_policy=rotation_policy
            )
            
            # Store key
            self.keys[key_hash] = key_obj
            self.keys_by_id[key_obj.id] = key_obj
            
            if tenant_id not in self.keys_by_tenant:
                self.keys_by_tenant[tenant_id] = []
            self.keys_by_tenant[tenant_id].append(key_hash)
            
            # Handle rotating keys
            if key_type == KeyType.ROTATING:
                if tenant_id not in self.circular_pools:
                    pool_size = rotation_policy.get('pool_size', 5) if rotation_policy else 5
                    rotation_interval = rotation_policy.get('rotation_interval_hours', 24) if rotation_policy else 24
                    self.circular_pools[tenant_id] = CircularKeyPool(pool_size, rotation_interval)
                self.circular_pools[tenant_id].add_key(key_obj)
            
            return {
                "raw_key": raw_key,  # SHOW THIS ONCE TO USER
                "key_obj": key_obj,
                "key_hash": key_hash,
                "key_prefix": key_prefix
            }
    
    def generate_circular_pool(
        self,
        tenant_id: str,
        pool_size: int = 5,
        rotation_interval_hours: int = 24,
        expires_in_days: int = 30
    ) -> List[Dict]:
        """
        Generate a circular pool of rotating API keys
        
        Returns:
            List of key data (raw keys to show to user)
        """
        with self.lock:
            # Create pool
            self.circular_pools[tenant_id] = CircularKeyPool(pool_size, rotation_interval_hours)
            
            rotation_policy = {
                "pool_size": pool_size,
                "rotation_interval_hours": rotation_interval_hours,
                "expires_in_days": expires_in_days,
                "auto_rotate": True
            }
            
            generated_keys = []
            for i in range(pool_size):
                key_data = self.generate_key(
                    tenant_id=tenant_id,
                    key_type=KeyType.ROTATING,
                    label=f"Circular Pool Key {i+1}",
                    expires_in_days=expires_in_days,
                    rotation_policy=rotation_policy
                )
                self.circular_pools[tenant_id].add_key(key_data['key_obj'])
                generated_keys.append(key_data)
            
            return generated_keys
    
    def get_next_circular_key(self, tenant_id: str) -> Optional[APIKey]:
        """Get the next key from the circular pool"""
        if tenant_id not in self.circular_pools:
            return None
        return self.circular_pools[tenant_id].get_next_key()
    
    def validate_key(self, raw_key: str) -> Optional[APIKey]:
        """Validate a raw API key"""
        key_hash = self._hash_key(raw_key)
        
        with self.lock:
            key = self.keys.get(key_hash)
            
            if not key:
                return None
            
            if not key.is_valid():
                if key.is_expired() and key.status == KeyStatus.ACTIVE:
                    key.status = KeyStatus.EXPIRED
                    self._update_key(key)
                return None
            
            # Update usage
            key.usage_count += 1
            key.last_used_at = datetime.utcnow()
            self._update_key(key)
            
            # Handle temporary keys
            if key.key_type == KeyType.TEMPORARY and key.max_usage_limit:
                if key.usage_count >= key.max_usage_limit:
                    key.status = KeyStatus.EXPIRED
                    self._update_key(key)
            
            return key
    
    def revoke_key(self, key_id: str, reason: str = "") -> bool:
        """Revoke an API key"""
        with self.lock:
            key = self.keys_by_id.get(key_id)
            if not key:
                return False
            
            key.status = KeyStatus.REVOKED
            key.metadata['revoked_reason'] = reason
            key.metadata['revoked_at'] = datetime.utcnow().isoformat()
            self._update_key(key)
            
            # Remove from circular pool if present
            if key.tenant_id in self.circular_pools:
                self.circular_pools[key.tenant_id].remove_key(key_id)
            
            return True
    
    def rotate_key(self, key_id: str) -> Optional[Dict]:
        """
        Manually rotate a key (generate new one, mark old as rotated)
        """
        with self.lock:
            old_key = self.keys_by_id.get(key_id)
            if not old_key:
                return None
            
            # Generate new key
            new_key_data = self.generate_key(
                tenant_id=old_key.tenant_id,
                key_type=old_key.key_type,
                label=old_key.metadata.get('label', '') + ' (Rotated)',
                expires_in_days=(old_key.expires_at - datetime.utcnow()).days if old_key.expires_at else None,
                max_usage_limit=old_key.max_usage_limit,
                rate_limit_per_minute=old_key.rate_limit_per_minute,
                rotation_policy=old_key.rotation_policy,
                parent_key_id=old_key.id,
                metadata={**old_key.metadata, 'rotated_from': old_key.id}
            )
            
            # Mark old key as rotated
            old_key.status = KeyStatus.ROTATED
            old_key.metadata['rotated_to'] = new_key_data['key_obj'].id
            old_key.metadata['rotated_at'] = datetime.utcnow().isoformat()
            self._update_key(old_key)
            
            return new_key_data
    
    def suspend_key(self, key_id: str, reason: str = "") -> bool:
        """Temporarily suspend a key"""
        with self.lock:
            key = self.keys_by_id.get(key_id)
            if not key or key.status != KeyStatus.ACTIVE:
                return False
            
            key.status = KeyStatus.SUSPENDED
            key.metadata['suspended_reason'] = reason
            key.metadata['suspended_at'] = datetime.utcnow().isoformat()
            self._update_key(key)
            return True
    
    def reactivate_key(self, key_id: str) -> bool:
        """Reactivate a suspended key"""
        with self.lock:
            key = self.keys_by_id.get(key_id)
            if not key or key.status != KeyStatus.SUSPENDED:
                return False
            
            if key.is_expired():
                return False
            
            key.status = KeyStatus.ACTIVE
            key.metadata['reactivated_at'] = datetime.utcnow().isoformat()
            self._update_key(key)
            return True
    
    def extend_expiry(self, key_id: str, additional_days: int) -> bool:
        """Extend the expiry date of a key"""
        with self.lock:
            key = self.keys_by_id.get(key_id)
            if not key:
                return False
            
            if key.expires_at:
                key.expires_at = key.expires_at + timedelta(days=additional_days)
            else:
                key.expires_at = datetime.utcnow() + timedelta(days=additional_days)
            
            key.metadata['expiry_extended_at'] = datetime.utcnow().isoformat()
            key.metadata['expiry_extended_by_days'] = additional_days
            self._update_key(key)
            return True
    
    def get_tenant_keys(self, tenant_id: str, include_expired: bool = False) -> List[APIKey]:
        """Get all keys for a tenant"""
        with self.lock:
            key_hashes = self.keys_by_tenant.get(tenant_id, [])
            keys = [self.keys[h] for h in key_hashes if h in self.keys]
            
            if not include_expired:
                keys = [k for k in keys if k.status in [KeyStatus.ACTIVE, KeyStatus.SUSPENDED]]
            
            return sorted(keys, key=lambda k: k.created_at, reverse=True)
    
    def get_key_stats(self, tenant_id: str) -> Dict:
        """Get statistics for tenant's API keys"""
        with self.lock:
            keys = self.get_tenant_keys(tenant_id, include_expired=True)
            
            return {
                "total_keys": len(keys),
                "active_keys": len([k for k in keys if k.status == KeyStatus.ACTIVE]),
                "expired_keys": len([k for k in keys if k.status == KeyStatus.EXPIRED]),
                "revoked_keys": len([k for k in keys if k.status == KeyStatus.REVOKED]),
                "suspended_keys": len([k for k in keys if k.status == KeyStatus.SUSPENDED]),
                "rotated_keys": len([k for k in keys if k.status == KeyStatus.ROTATED]),
                "circular_pool_size": len(self.circular_pools.get(tenant_id, CircularKeyPool()).keys),
                "total_usage": sum(k.usage_count for k in keys),
                "keys_by_type": {
                    "permanent": len([k for k in keys if k.key_type == KeyType.PERMANENT]),
                    "temporary": len([k for k in keys if k.key_type == KeyType.TEMPORARY]),
                    "rotating": len([k for k in keys if k.key_type == KeyType.ROTATING]),
                    "ephemeral": len([k for k in keys if k.key_type == KeyType.EPHEMERAL])
                }
            }
    
    def _generate_raw_key(self, tenant_id: str) -> str:
        """Generate a cryptographically secure API key"""
        random_part = secrets.token_urlsafe(48)
        tenant_part = tenant_id[:8] if len(tenant_id) >= 8 else tenant_id
        timestamp = hex(int(datetime.utcnow().timestamp()))[2:]
        return f"cm_{tenant_part}_{timestamp}_{random_part}"
    
    def _hash_key(self, raw_key: str) -> str:
        """Hash the raw key for storage"""
        return hashlib.sha256(raw_key.encode()).hexdigest()
    
    def _update_key(self, key: APIKey):
        """Update key in all indexes"""
        self.keys[key.key_hash] = key
        self.keys_by_id[key.id] = key
    
    def _cleanup_expired_keys(self):
        """Background thread to cleanup expired keys"""
        while True:
            time.sleep(3600)  # Run every hour
            
            with self.lock:
                now = datetime.utcnow()
                for key in list(self.keys.values()):
                    if key.status == KeyStatus.ACTIVE and key.expires_at and now > key.expires_at:
                        key.status = KeyStatus.EXPIRED
                        self._update_key(key)


# Global instance
api_key_manager = APIKeyManager()
