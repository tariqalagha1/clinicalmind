# ClinicalMind AI - Local Testing Guide

## Quick Start (Run without Docker)

If Docker is taking too long, you can test the app directly:

### 1. Start Backend Locally

```bash
cd "/Users/tariqalagha/Desktop/new qodar/clinicalmind-ai/backend"

# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend will be at: http://localhost:8000

### 2. Start Frontend Locally

```bash
cd "/Users/tariqalagha/Desktop/new qodar/clinicalmind-ai/frontend"

# Install dependencies
npm install

# Start development server
npm run dev
```

Frontend will be at: http://localhost:3000

---

## Testing the Application

### Method 1: Web Browser (UI Testing)

1. **Open Frontend**: http://localhost:3000
   - You'll see the ClinicalMind AI dashboard
   - Arabic RTL interface with 3 tabs

2. **Test Clinical Notes**:
   - Click "الملاحظات السريرية" (Clinical Notes)
   - Type in the text area: "Patient has chest pain"
   - Click "توليد الملاحظة" (Generate Note)
   - See the AI-generated SOAP note

3. **Test Lab Summary**:
   - Click "التحاليل المخبرية" (Lab Results)
   - Enter patient ID: "TEST001"
   - Click "تحليل النتائج" (Analyze)
   - See prioritized lab results

4. **Test Handover**:
   - Click "تسليم الورديات" (Shift Handover)
   - Select ward: "ICU"
   - Select shift: "صباحية" (Morning)
   - Click "توليد التقرير" (Generate Report)
   - See SBAR format handover

### Method 2: API Testing (curl or Postman)

**Test Health Endpoint:**
```bash
curl http://localhost:8000/
```

**Test API Docs (Swagger UI):**
Open in browser: http://localhost:8000/docs

**Create a Hospital (Admin):**
```bash
curl -X POST http://localhost:8000/admin/keys/tenants \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Hospital",
    "slug": "test-hospital",
    "plan": "pro"
  }'
```

**Generate API Key:**
```bash
curl -X POST http://localhost:8000/admin/keys/generate \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j" \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id": "PASTE_FROM_ABOVE",
    "label": "Test Key"
  }'
```

**Test Agent with Key:**
```bash
curl -X POST http://localhost:8000/api/notes/generate \
  -H "X-Api-Key: PASTE_KEY_HERE" \
  -H "Content-Type: application/json" \
  -d '{"input_text": "Patient has fever"}'
```

---

## Method 3: Python Test Script

Create a test file:

```python
# test_app.py
import requests

BASE_URL = "http://localhost:8000"
ADMIN_SECRET = "cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"

# Test 1: Health check
print("1. Testing health endpoint...")
response = requests.get(f"{BASE_URL}/")
print(f"   Status: {response.status_code}")
print(f"   Response: {response.json()}")

# Test 2: Create tenant
print("\n2. Creating test hospital...")
response = requests.post(
    f"{BASE_URL}/admin/keys/tenants",
    headers={"X-Admin-Secret": ADMIN_SECRET},
    json={
        "name": "Test Hospital",
        "slug": "test-hospital",
        "plan": "pro"
    }
)
print(f"   Status: {response.status_code}")
tenant = response.json()
print(f"   Tenant ID: {tenant.get('tenant_id')}")

# Test 3: Generate API key
print("\n3. Generating API key...")
response = requests.post(
    f"{BASE_URL}/admin/keys/generate",
    headers={"X-Admin-Secret": ADMIN_SECRET},
    json={
        "tenant_id": tenant.get('tenant_id'),
        "label": "Test Key"
    }
)
print(f"   Status: {response.status_code}")
key_data = response.json()
api_key = key_data.get('raw_key')
print(f"   API Key: {api_key[:20]}...")

# Test 4: Call agent with key
print("\n4. Testing agent with API key...")
response = requests.post(
    f"{BASE_URL}/api/notes/generate",
    headers={"X-Api-Key": api_key},
    json={"input_text": "Patient has chest pain"}
)
print(f"   Status: {response.status_code}")
print(f"   Response preview: {str(response.json())[:200]}...")

# Test 5: Call agent without key (should fail)
print("\n5. Testing agent WITHOUT API key...")
response = requests.post(
    f"{BASE_URL}/api/notes/generate",
    json={"input_text": "Patient has chest pain"}
)
print(f"   Status: {response.status_code} (should be 401 or 422)")

print("\n✅ All tests completed!")
```

Run it:
```bash
python3 test_app.py
```

---

## Viewing Logs

**Docker logs:**
```bash
docker-compose logs -f backend
docker-compose logs -f frontend
```

**Local logs:**
- Backend: Shows in terminal where you ran `uvicorn`
- Frontend: Shows in terminal where you ran `npm run dev`

---

## Common Issues

**Port already in use:**
```bash
# Kill processes on port 8000 or 3000
lsof -ti:8000 | xargs kill -9
lsof -ti:3000 | xargs kill -9
```

**Database connection error:**
Make sure PostgreSQL is running with pgvector extension.

**Module not found:**
```bash
# Reinstall dependencies
pip install -r requirements.txt
npm install
```
