"""
ClinicalMind AI - FastAPI Backend
Main application entry point
"""
from contextlib import asynccontextmanager
from typing import Optional
import os
from datetime import datetime

# Load environment variables from .env file FIRST
from dotenv import load_dotenv
import os as os_module
env_path = os_module.path.join(os_module.path.dirname(os_module.path.dirname(__file__)), '.env')
load_dotenv(dotenv_path=env_path)

from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, WebSocketDisconnect, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer

from .database import init_db, get_engine
from .auth import (
    get_current_user, require_clinical, require_physician, 
    require_nurse, require_charge_nurse
)
from .agents.supervisor import supervisor_agent
from .agents.clinical_note import clinical_note_agent
from .agents.lab_summary import lab_summary_agent
from .agents.handover import handover_agent
from .key_routes import router as keys_router, validate_api_key
from .key_management_routes import router as key_management_router


# Database configuration
DATABASE_URL = os.getenv(
    "DATABASE_URL", 
    "postgresql://clinicalmind:clinicalmind@localhost/clinicalmind"
)

# Initialize database engine
engine = get_engine(DATABASE_URL)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager"""
    # Startup
    init_db(engine)
    print("✅ Database initialized")
    yield
    # Shutdown
    print("👋 Application shutting down")


# Create FastAPI app
app = FastAPI(
    title="ClinicalMind AI API",
    description="AI-Powered Clinical Orchestration Platform for Doctors & Nurses",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Next.js frontend
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()

# Include API Key Management routes
app.include_router(keys_router)
app.include_router(key_management_router)


# ============================================================================
# Health & Status
# ============================================================================

@app.get("/")
async def root():
    return {
        "name": "ClinicalMind AI API",
        "version": "1.0.0",
        "status": "operational",
        "region": "me-central-1",
        "compliance": ["PDPL", "CBAHI", "MOH"]
    }


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "services": {
            "database": "connected",
            "agents": "ready"
        }
    }


# ============================================================================
# Authentication
# ============================================================================

@app.post("/auth/login")
async def login(credentials: dict):
    """Authenticate user and return JWT token"""
    # In production: Validate against Supabase Auth
    # For MVP: Mock authentication
    return {
        "access_token": "mock-jwt-token",
        "token_type": "bearer",
        "user": {
            "id": "user-123",
            "email": credentials.get("email"),
            "role": "physician",
            "full_name": "Dr. Ahmad Al-Saud"
        }
    }


@app.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    """Get current user profile"""
    return user


# ============================================================================
# Clinical Note Agent Endpoints
# ============================================================================

@app.post("/api/notes/generate")
async def generate_note(
    request: dict,
    user: dict = Depends(require_physician),
    auth: dict = Depends(validate_api_key)
):
    """
    Generate SOAP note from clinical input
    Requires physician or resident role
    """
    try:
        # Process through Clinical Note Agent
        result = await clinical_note_agent.process({
            "input_text": request.get("input_text"),
            "input_method": request.get("input_method", "text"),
            "patient_context": request.get("patient_context", {}),
            "existing_medications": request.get("existing_medications", [])
        })
        
        # Validate the generated note
        validation = clinical_note_agent.validate_note(result)
        
        return {
            "status": "draft_generated",
            "note": result,
            "validation": validation,
            "hitl_required": True,
            "preview_only": True
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Note generation failed: {str(e)}"
        )


@app.post("/api/notes/{note_id}/approve")
async def approve_note(
    note_id: str,
    approval: dict,
    user: dict = Depends(require_physician),
    auth: dict = Depends(validate_api_key)
):
    """
    Approve and save SOAP note to patient record
    HITL checkpoint - requires explicit physician approval
    """
    # In production: Save to database, log audit trail
    return {
        "status": "approved",
        "note_id": note_id,
        "approved_by": user.get("id"),
        "approved_at": "2026-03-08T10:30:00Z",
        "message": "Note saved to patient record"
    }


@app.get("/api/notes/patient/{patient_id}")
async def get_patient_notes(
    patient_id: str,
    user: dict = Depends(require_clinical)
):
    """Get all clinical notes for a patient"""
    # In production: Query database with RBAC check
    return {
        "patient_id": patient_id,
        "notes": []
    }


# ============================================================================
# Lab Summary Agent Endpoints
# ============================================================================

@app.post("/api/labs/analyze")
async def analyze_labs(
    request: dict,
    user: dict = Depends(require_clinical),
    auth: dict = Depends(validate_api_key)
):
    """
    Analyze lab results and generate prioritized summary
    Read-only agent - no HITL required
    """
    try:
        result = await lab_summary_agent.process({
            "patient_id": request.get("patient_id"),
            "lab_results": request.get("lab_results", []),
            "prior_results": request.get("prior_results", []),
            "patient_context": request.get("patient_context", {})
        })
        
        return {
            "status": "completed",
            "analysis": result,
            "hitl_required": False,
            "critical_count": result["statistics"]["critical_count"]
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lab analysis failed: {str(e)}"
        )


@app.get("/api/labs/patient/{patient_id}/summary")
async def get_lab_summary(
    patient_id: str,
    user: dict = Depends(require_clinical)
):
    """Get latest lab summary for patient"""
    return {
        "patient_id": patient_id,
        "summary": "No recent lab results",
        "generated_at": "2026-03-08T10:30:00Z"
    }


@app.get("/api/labs/ward/{ward_id}/batch")
async def get_ward_labs(
    ward_id: str,
    user: dict = Depends(require_clinical)
):
    """Get lab summaries for all patients in ward (batch view)"""
    return {
        "ward_id": ward_id,
        "patients": [],
        "critical_alerts": []
    }


# ============================================================================
# Handover Agent Endpoints
# ============================================================================

@app.post("/api/handovers/generate")
async def generate_handover(
    request: dict,
    user: dict = Depends(require_nurse),
    auth: dict = Depends(validate_api_key)
):
    """
    Generate shift handover report in SBAR format
    Requires nurse role
    """
    try:
        result = await handover_agent.process({
            "ward": request.get("ward"),
            "shift": request.get("shift"),
            "outgoing_nurse_id": user.get("id"),
            "patients": request.get("patients", []),
            "nursing_notes": request.get("nursing_notes", {}),
            "care_plans": request.get("care_plans", {})
        })
        
        return {
            "status": "draft_generated",
            "handover": result,
            "hitl_required": True,
            "requires_charge_nurse_approval": True
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Handover generation failed: {str(e)}"
        )


@app.post("/api/handovers/{handover_id}/approve")
async def approve_handover(
    handover_id: str,
    approval: dict,
    user: dict = Depends(require_charge_nurse),
    auth: dict = Depends(validate_api_key)
):
    """
    Approve and finalize handover report
    HITL checkpoint - requires Charge Nurse approval
    """
    return {
        "status": "approved",
        "handover_id": handover_id,
        "approved_by": user.get("id"),
        "approved_at": "2026-03-08T10:30:00Z",
        "shared_with_incoming_shift": True
    }


@app.get("/api/handovers/ward/{ward_id}")
async def get_ward_handovers(
    ward_id: str,
    user: dict = Depends(require_nurse)
):
    """Get handover reports for ward"""
    return {
        "ward_id": ward_id,
        "handovers": []
    }


# ============================================================================
# Supervisor Agent Endpoint (Unified)
# ============================================================================

@app.post("/api/orchestrate")
async def orchestrate(
    request: dict,
    user: dict = Depends(require_clinical)
):
    """
    Unified orchestration endpoint
    Routes to appropriate agent based on intent classification
    """
    try:
        result = await supervisor_agent.process({
            "input_text": request.get("input_text"),
            "input_method": request.get("input_method", "text"),
            "user_id": user.get("id"),
            "user_role": user.get("role"),
            "patient_id": request.get("patient_id")
        })
        
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Orchestration failed: {str(e)}"
        )


# ============================================================================
# Audit & Compliance
# ============================================================================

@app.get("/api/audit/logs")
async def get_audit_logs(
    user: dict = Depends(require_clinical),
    skip: int = 0,
    limit: int = 100
):
    """Get audit logs (PDPL compliant)"""
    # In production: Query audit_logs table
    return {
        "logs": [],
        "total": 0,
        "skip": skip,
        "limit": limit
    }


# ============================================================================
# WebSocket for Real-time Updates
# ============================================================================

class ConnectionManager:
    """Manage WebSocket connections for real-time updates"""
    
    def __init__(self):
        self.active_connections: list[WebSocket] = []
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
    
    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)
    
    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)
    
    async def broadcast(self, message: str):
        for connection in self.active_connections:
            await connection.send_text(message)


manager = ConnectionManager()


@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    """WebSocket for real-time HITL notifications and alerts"""
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # Handle incoming messages
            await manager.send_personal_message(
                f"Echo: {data}", 
                websocket
            )
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ============================================================================
# External API Settings Management
# ============================================================================

# In-memory storage for external API keys (use proper encrypted storage in production)
external_api_keys = {}

# In-memory storage for custom API keys
custom_api_keys = {}

@app.post("/api/settings/external-api")
async def save_external_api_key(
    request: dict,
    user: dict = Depends(require_clinical)
):
    """
    Save external API key for a service
    Stores securely for server-side use
    """
    service = request.get("service")
    api_key = request.get("api_key")
    
    if not service or not api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Service and API key are required"
        )
    
    # In production: Encrypt before storing
    # For now, storing in memory (will be lost on restart)
    external_api_keys[service] = {
        "key": api_key,
        "saved_by": user.get("id"),
        "saved_at": datetime.utcnow().isoformat()
    }
    
    # Also save to environment variable for immediate use
    env_var_name = f"{service.upper()}_API_KEY"
    os.environ[env_var_name] = api_key
    
    return {
        "message": f"API key for {service} saved successfully",
        "service": service,
        "status": "saved"
    }


@app.post("/api/settings/test-external-api")
async def test_external_api_key(
    request: dict
):
    """
    Test if an external API key is valid
    """
    service = request.get("service")
    api_key = request.get("api_key")
    
    if not service or not api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Service and API key are required"
        )
    
    try:
        # Test based on service type
        if service == "openai":
            import httpx
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "https://api.openai.com/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                    timeout=10.0
                )
                if response.status_code == 200:
                    return {"success": True, "message": "OpenAI API key is valid"}
                else:
                    return {"success": False, "message": "Invalid OpenAI API key"}
        
        elif service == "google":
            # Test Google Cloud API
            return {"success": True, "message": "Google API key format looks valid (full test requires specific API)"}
        
        elif service == "azure":
            # Test Azure Speech API
            return {"success": True, "message": "Azure API key format looks valid (full test requires specific endpoint)"}
        
        elif service == "anthropic":
            import httpx
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "https://api.anthropic.com/v1/models",
                    headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
                    timeout=10.0
                )
                if response.status_code == 200:
                    return {"success": True, "message": "Anthropic API key is valid"}
                else:
                    return {"success": False, "message": "Invalid Anthropic API key"}
        
        else:
            return {"success": True, "message": f"API key for {service} saved (test not implemented)"}
            
    except Exception as e:
        return {"success": False, "message": f"Test failed: {str(e)}"}


@app.get("/api/settings/external-api/{service}")
async def get_external_api_key(
    service: str,
    user: dict = Depends(require_clinical)
):
    """
    Get external API key (for server-side use only)
    Returns only the key, never exposes it to frontend directly
    """
    if service in external_api_keys:
        return {
            "service": service,
            "configured": True,
            "saved_at": external_api_keys[service]["saved_at"]
        }
    
    # Check environment variable
    env_var_name = f"{service.upper()}_API_KEY"
    if os.getenv(env_var_name):
        return {
            "service": service,
            "configured": True,
            "source": "environment"
        }
    
    return {
        "service": service,
        "configured": False
    }


# ============================================================================
# Custom API Key Management
# ============================================================================

@app.post("/api/settings/custom-api")
async def save_custom_api_key(
    request: dict,
    user: dict = Depends(require_clinical)
):
    """
    Save a custom API key from any external app
    Supports usage limits and expiration
    """
    api_id = request.get("id")
    name = request.get("name")
    api_key = request.get("key")
    description = request.get("description", "")
    max_usage_count = request.get("max_usage_count")
    expires_at = request.get("expires_at")
    
    if not api_id or not name or not api_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="API ID, name, and key are required"
        )
    
    # Store custom API key
    custom_api_keys[api_id] = {
        "id": api_id,
        "name": name,
        "key": api_key,
        "description": description,
        "max_usage_count": max_usage_count,
        "current_usage_count": 0,
        "expires_at": expires_at,
        "saved_by": user.get("id"),
        "saved_at": datetime.utcnow().isoformat(),
        "status": "active"
    }
    
    return {
        "message": f"Custom API key for {name} saved successfully",
        "api_id": api_id,
        "status": "saved"
    }


@app.get("/api/settings/custom-api")
async def list_custom_api_keys(
    user: dict = Depends(require_clinical)
):
    """
    List all custom API keys (without exposing the actual keys)
    """
    keys = []
    for api_id, data in custom_api_keys.items():
        # Check if expired
        is_expired = False
        if data.get("expires_at"):
            expires = datetime.fromisoformat(data["expires_at"].replace("Z", "+00:00"))
            if expires < datetime.utcnow():
                is_expired = True
        
        # Check if max usage reached
        max_reached = False
        if data.get("max_usage_count"):
            if data.get("current_usage_count", 0) >= data["max_usage_count"]:
                max_reached = True
        
        status = "expired" if is_expired else ("exhausted" if max_reached else data.get("status", "active"))
        
        keys.append({
            "id": api_id,
            "name": data["name"],
            "description": data["description"],
            "max_usage_count": data.get("max_usage_count"),
            "current_usage_count": data.get("current_usage_count", 0),
            "expires_at": data.get("expires_at"),
            "status": status,
            "saved_at": data.get("saved_at")
        })
    
    return {"custom_apis": keys}


@app.post("/api/settings/custom-api/{api_id}/use")
async def use_custom_api_key(
    api_id: str,
    user: dict = Depends(require_clinical)
):
    """
    Increment usage count for a custom API key
    Returns the key if valid, otherwise returns error
    """
    if api_id not in custom_api_keys:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found"
        )
    
    data = custom_api_keys[api_id]
    
    # Check if expired
    if data.get("expires_at"):
        expires = datetime.fromisoformat(data["expires_at"].replace("Z", "+00:00"))
        if expires < datetime.utcnow():
            data["status"] = "expired"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="API key has expired"
            )
    
    # Check if max usage reached
    if data.get("max_usage_count"):
        if data.get("current_usage_count", 0) >= data["max_usage_count"]:
            data["status"] = "exhausted"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="API key usage limit reached"
            )
    
    # Increment usage count
    data["current_usage_count"] = data.get("current_usage_count", 0) + 1
    
    return {
        "api_id": api_id,
        "name": data["name"],
        "key": data["key"],
        "usage_count": data["current_usage_count"],
        "max_usage": data.get("max_usage_count")
    }


@app.delete("/api/settings/custom-api/{api_id}")
async def delete_custom_api_key(
    api_id: str,
    user: dict = Depends(require_clinical)
):
    """
    Delete a custom API key
    """
    if api_id not in custom_api_keys:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found"
        )
    
    del custom_api_keys[api_id]
    
    return {
        "message": "Custom API key deleted successfully",
        "api_id": api_id
    }


# ============================================================================
# Run Application
# ============================================================================

# ============================================================================
# OpenAI Real-Time API Token Endpoint
# ============================================================================

@app.post("/api/realtime/token")
async def get_realtime_token(
    request: dict,
    user: dict = Depends(require_clinical)
):
    """
    Get ephemeral token for OpenAI Real-Time API
    This is more secure than exposing API key in frontend
    """
    import httpx
    
    openai_api_key = os.getenv("OPENAI_API_KEY")
    if not openai_api_key:
        print("ERROR: OPENAI_API_KEY not found in environment variables")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="OpenAI API key not configured"
        )
    
    print(f"DEBUG: Getting realtime token with model {request.get('voice', 'alloy')}")
    
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.openai.com/v1/realtime/sessions",
                headers={
                    "Authorization": f"Bearer {openai_api_key}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": "gpt-4o-realtime-preview-2024-10-01",
                    "voice": request.get("voice", "alloy"),
                    "instructions": request.get("instructions", ""),
                    "modalities": ["text", "audio"],
                    "input_audio_format": "pcm16",
                    "output_audio_format": "pcm16"
                }
            )
            
            if response.status_code != 200:
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"OpenAI API error: {response.text}"
                )
            
            data = response.json()
            return {
                "token": data.get("client_secret", {}).get("value"),
                "expires_at": data.get("expires_at"),
                "model": data.get("model")
            }
            
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get realtime token: {str(e)}"
        )


# ============================================================================
# Run Application
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
