"""
ClinicalMind AI - Database Models
PostgreSQL with pgvector for semantic search
"""
from datetime import datetime
from typing import Optional, List
from enum import Enum
import uuid
import hashlib
import secrets

from sqlalchemy import (
    create_engine, Column, String, DateTime, Text, 
    ForeignKey, Enum as SQLEnum, Float, Boolean, JSON, Integer
)
from sqlalchemy.dialects.postgresql import UUID
from pgvector.sqlalchemy import Vector as VECTOR
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship

Base = declarative_base()


class UserRole(str, Enum):
    PHYSICIAN = "physician"
    RESIDENT = "resident"
    NURSE = "nurse"
    CHARGE_NURSE = "charge_nurse"
    ADMIN = "admin"


class NoteStatus(str, Enum):
    DRAFT = "draft"
    PENDING_APPROVAL = "pending_approval"
    APPROVED = "approved"
    REJECTED = "rejected"


class LabPriority(str, Enum):
    CRITICAL = "critical"
    ABNORMAL = "abnormal"
    NORMAL = "normal"


class User(Base):
    __tablename__ = "users"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    role = Column(SQLEnum(UserRole), nullable=False)
    license_number = Column(String(100))
    department = Column(String(100))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login = Column(DateTime)
    
    # Relationships
    notes = relationship("ClinicalNote", back_populates="author", foreign_keys="ClinicalNote.author_id")
    audit_logs = relationship("AuditLog", back_populates="user")


class Patient(Base):
    __tablename__ = "patients"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    mrn = Column(String(50), unique=True, nullable=False)  # Medical Record Number
    full_name = Column(String(255), nullable=False)
    date_of_birth = Column(DateTime)
    gender = Column(String(20))
    phone = Column(String(50))
    ward = Column(String(50))
    bed_number = Column(String(20))
    admission_date = Column(DateTime)
    diagnosis = Column(Text)
    allergies = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    notes = relationship("ClinicalNote", back_populates="patient")
    lab_results = relationship("LabResult", back_populates="patient")
    handovers = relationship("Handover", back_populates="patient")


class ClinicalNote(Base):
    __tablename__ = "clinical_notes"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    author_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    
    # SOAP Structure
    subjective = Column(Text)
    objective = Column(Text)
    assessment = Column(Text)
    plan = Column(Text)
    
    # AI-generated content
    ai_subjective = Column(Text)
    ai_objective = Column(Text)
    ai_assessment = Column(Text)
    ai_plan = Column(Text)
    
    # ICD Codes
    icd_codes = Column(JSON, default=list)  # [{"code": "J18.9", "description": "...", "confidence": 0.95}]
    
    # Drug interactions
    drug_alerts = Column(JSON, default=list)  # [{"drug1": "...", "drug2": "...", "severity": "high"}]
    
    # Metadata
    status = Column(SQLEnum(NoteStatus), default=NoteStatus.DRAFT)
    input_method = Column(String(20))  # voice, text, structured
    original_input = Column(Text)  # Raw input for audit
    
    # HITL tracking
    ai_generated_at = Column(DateTime)
    approved_at = Column(DateTime)
    approved_by = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Vector embedding for semantic search
    embedding = Column(VECTOR(1536))
    
    # Relationships
    patient = relationship("Patient", back_populates="notes")
    author = relationship("User", back_populates="notes", foreign_keys=[author_id])


class LabResult(Base):
    __tablename__ = "lab_results"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    
    # Test details
    test_name = Column(String(255), nullable=False)
    test_name_ar = Column(String(255))  # Arabic name
    test_code = Column(String(50))
    
    # Results
    value = Column(String(100))
    unit = Column(String(50))
    reference_range_low = Column(Float)
    reference_range_high = Column(Float)
    
    # AI Analysis
    priority = Column(SQLEnum(LabPriority), default=LabPriority.NORMAL)
    ai_summary = Column(Text)  # Plain language explanation
    trend = Column(String(20))  # improving, stable, worsening
    suggested_actions = Column(JSON, default=list)
    
    # Metadata
    result_date = Column(DateTime, nullable=False)
    reported_by = Column(String(255))
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    patient = relationship("Patient", back_populates="lab_results")


class Handover(Base):
    __tablename__ = "handovers"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    
    # Shift details
    shift_date = Column(DateTime, nullable=False)
    outgoing_shift = Column(String(50), nullable=False)  # morning, evening, night
    incoming_shift = Column(String(50), nullable=False)
    
    # SBAR Structure
    situation = Column(Text)
    background = Column(Text)
    assessment = Column(Text)
    recommendation = Column(Text)
    
    # AI-generated
    ai_situation = Column(Text)
    ai_background = Column(Text)
    ai_assessment = Column(Text)
    ai_recommendation = Column(Text)
    
    # Task tracking
    pending_medications = Column(JSON, default=list)
    open_orders = Column(JSON, default=list)
    deterioration_flags = Column(JSON, default=list)
    
    # Status
    status = Column(SQLEnum(NoteStatus), default=NoteStatus.DRAFT)
    
    # HITL tracking
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    approved_by = Column(UUID(as_uuid=True), ForeignKey("users.id"))
    approved_at = Column(DateTime)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    patient = relationship("Patient", back_populates="handovers")


class AuditLog(Base):
    """PDPL-compliant audit logging"""
    __tablename__ = "audit_logs"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    action = Column(String(50), nullable=False)  # read, write, approve, reject
    resource_type = Column(String(50), nullable=False)  # patient, note, lab, handover
    resource_id = Column(UUID(as_uuid=True))
    
    # Details
    data_fields_accessed = Column(JSON, default=list)
    ip_address = Column(String(45))
    user_agent = Column(Text)
    
    # AI-specific
    agent_type = Column(String(50))  # clinical_note, lab_summary, handover
    hitl_checkpoint = Column(Boolean, default=False)
    ai_confidence = Column(Float)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    user = relationship("User", back_populates="audit_logs")


# Database connection
def get_engine(database_url: str):
    return create_engine(database_url)


def init_db(engine):
    """Initialize database tables"""
    Base.metadata.create_all(bind=engine)


def get_session_maker(engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)


# ── API KEY MANAGEMENT TABLES ─────────────────────────────────────

class Tenant(Base):
    __tablename__ = "tenants"
    id         = Column(String(36),  primary_key=True, default=lambda: str(uuid.uuid4()))
    name       = Column(String(200), nullable=False)
    name_ar    = Column(String(200))
    slug       = Column(String(100), unique=True, nullable=False)
    plan       = Column(String(50),  default="starter")
    is_active  = Column(Boolean,     default=True)
    created_at = Column(DateTime,    default=datetime.utcnow)
    notes      = Column(String(500))
    # Stripe billing
    stripe_customer_id      = Column(String(100), nullable=True)
    stripe_subscription_id  = Column(String(100), nullable=True)
    subscription_status     = Column(String(50),  default="trialing")  # trialing | active | past_due | canceled
    trial_ends_at           = Column(DateTime,    nullable=True)
    current_period_end      = Column(DateTime,    nullable=True)


class APIKey(Base):
    __tablename__ = "api_keys"
    id                 = Column(String(36),  primary_key=True, default=lambda: str(uuid.uuid4()))
    tenant_id          = Column(String(36),  nullable=False)
    key_hash           = Column(String(64),  unique=True, nullable=False)
    key_prefix         = Column(String(20),  nullable=False)
    label              = Column(String(100), nullable=False)
    permissions        = Column(JSON,        default=list)
    is_active          = Column(Boolean,     default=True)
    created_at         = Column(DateTime,    default=datetime.utcnow)
    expires_at         = Column(DateTime,    nullable=True)
    last_used_at       = Column(DateTime,    nullable=True)
    calls_total        = Column(Integer,     default=0)
    rate_limit_per_min = Column(Integer,     default=60)


class KeyAuditLog(Base):
    __tablename__ = "key_audit_log"
    id         = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    key_id     = Column(String(36), nullable=False)
    tenant_id  = Column(String(36), nullable=False)
    action     = Column(String(50), nullable=False)
    detail     = Column(String(200))
    timestamp  = Column(DateTime,   default=datetime.utcnow)
    ip_address = Column(String(45))


# ── KEY HELPERS ───────────────────────────────────────────────────

PLAN_PERMISSIONS = {
    "starter":    ["read", "write:notes"],
    "pro":        ["read", "write:notes", "write:handover"],
    "enterprise": ["read", "write:notes", "write:handover", "admin"],
}


def make_key(tenant_slug: str):
    random     = secrets.token_urlsafe(32)
    raw_key    = f"cm_{tenant_slug}_{random}"
    key_hash   = hashlib.sha256(raw_key.encode()).hexdigest()
    key_prefix = f"cm_{tenant_slug}_" + random[:6] + "..."
    return raw_key, key_hash, key_prefix


def hash_only(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode()).hexdigest()
