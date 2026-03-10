#!/usr/bin/env python3
"""
ClinicalMind AI - Local Testing Script
Tests the backend API without needing to run the full server
"""
import os
import sys

# Set environment variables
os.environ['DATABASE_URL'] = 'postgresql://clinicalmind:clinicalmind@localhost:5435/clinicalmind'
os.environ['ADMIN_SECRET'] = 'cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j'

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
ADMIN_SECRET = "cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"

print("=" * 60)
print("ClinicalMind AI - Local API Test")
print("=" * 60)

# Test 1: Health Check
print("\n1. Testing Health Endpoint...")
response = client.get("/")
print(f"   Status: {response.status_code}")
print(f"   Response: {response.json()}")

# Test 2: Health Check
print("\n2. Testing Health Check...")
response = client.get("/health")
print(f"   Status: {response.status_code}")
print(f"   Response: {response.json()}")

# Test 3: Create Tenant (Admin)
print("\n3. Creating Test Hospital (Tenant)...")
response = client.post(
    "/admin/keys/tenants",
    headers={"X-Admin-Secret": ADMIN_SECRET},
    json={
        "name": "Test Hospital",
        "slug": "test-hospital",
        "plan": "pro"
    }
)
print(f"   Status: {response.status_code}")
if response.status_code == 200:
    tenant = response.json()
    print(f"   Tenant ID: {tenant.get('tenant_id')}")
else:
    print(f"   Response: {response.text}")
    tenant = None

# Test 4: Generate API Key
if tenant:
    print("\n4. Generating API Key...")
    response = client.post(
        "/admin/keys/generate",
        headers={"X-Admin-Secret": ADMIN_SECRET},
        json={
            "tenant_id": tenant.get('tenant_id'),
            "label": "Test Key"
        }
    )
    print(f"   Status: {response.status_code}")
    if response.status_code == 200:
        key_data = response.json()
        api_key = key_data.get('raw_key')
        print(f"   API Key: {api_key[:30]}...")
    else:
        print(f"   Response: {response.text}")
        api_key = None
else:
    api_key = None

# Test 5: Test Agent without API Key (should fail)
print("\n5. Testing Agent WITHOUT API Key (should fail)...")
response = client.post(
    "/api/notes/generate",
    json={"input_text": "Patient has chest pain"}
)
print(f"   Status: {response.status_code} (expected 401 or 422)")

# Test 6: Test Agent with API Key
if api_key:
    print("\n6. Testing Agent WITH API Key...")
    response = client.post(
        "/api/notes/generate",
        headers={"X-Api-Key": api_key},
        json={"input_text": "Patient has chest pain"}
    )
    print(f"   Status: {response.status_code}")
    if response.status_code == 200:
        result = response.json()
        print(f"   Status: {result.get('status')}")
        print(f"   HITL Required: {result.get('hitl_required')}")
        print(f"   Note Preview: {str(result.get('note', {}))[:100]}...")
    else:
        print(f"   Response: {response.text[:200]}")

# Test 7: Test Lab Analysis
if api_key:
    print("\n7. Testing Lab Analysis...")
    response = client.post(
        "/api/labs/analyze",
        headers={"X-Api-Key": api_key},
        json={
            "patient_id": "TEST001",
            "lab_results": [
                {"test_name": "Glucose", "value": "120", "unit": "mg/dL"},
                {"test_name": "HbA1c", "value": "7.2", "unit": "%"}
            ]
        }
    )
    print(f"   Status: {response.status_code}")
    if response.status_code == 200:
        result = response.json()
        print(f"   Status: {result.get('status')}")
        print(f"   Critical Count: {result.get('critical_count')}")
    else:
        print(f"   Response: {response.text[:200]}")

print("\n" + "=" * 60)
print("Tests completed!")
print("=" * 60)
