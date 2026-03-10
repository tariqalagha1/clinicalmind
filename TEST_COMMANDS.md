# ClinicalMind AI - Test Commands

## Action 1 & 2 Completed ✓

### 1. ADMIN_SECRET Changed
Updated in `docker-compose.yml`:
```yaml
ADMIN_SECRET=cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j
```

### 2. Agent Routes Locked
Added `auth: dict = Depends(validate_api_key)` to:
- POST /api/notes/generate
- POST /api/notes/{note_id}/approve
- POST /api/labs/analyze
- POST /api/handovers/generate
- POST /api/handovers/{handover_id}/approve

---

## Action 3 - End-to-End Tests

Run these commands after `docker-compose up -d` completes:

### TEST 1 — Create Hospital
```bash
curl -X POST http://localhost:8000/admin/keys/tenants \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Hospital",
    "name_ar": "مستشفى تجريبي",
    "slug": "test-hospital",
    "plan": "pro"
  }'
```

Expected response:
```json
{
  "tenant_id": "uuid-here",
  "name": "Test Hospital",
  "slug": "test-hospital",
  "plan": "pro",
  "created_at": "2026-03-08T..."
}
```

### TEST 2 — Generate API Key
Replace `PASTE_TENANT_ID` with the ID from Test 1:
```bash
curl -X POST http://localhost:8000/admin/keys/generate \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j" \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id": "PASTE_TENANT_ID",
    "label": "Production Key",
    "expires_days": 365
  }'
```

Expected response:
```json
{
  "key_id": "uuid-here",
  "tenant_id": "...",
  "tenant_name": "Test Hospital",
  "label": "Production Key",
  "key_prefix": "cm_test-hospital_abc...",
  "raw_key": "cm_test-hospital_xxxxxxxxxxxx",
  "permissions": ["read", "write:notes", "write:handover"],
  "expires_at": "2027-03-08T...",
  "warning": "Store this key securely — it will NOT be shown again."
}
```

**Save the `raw_key` value — you'll need it for Test 3**

### TEST 3 — Call Agent WITH Key (Should Succeed)
Replace `PASTE_RAW_KEY` with the key from Test 2:
```bash
curl -X POST http://localhost:8000/api/notes/generate \
  -H "X-Api-Key: PASTE_RAW_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input_text": "Patient has chest pain for 2 hours"
  }'
```

Expected: 200 OK with SOAP note draft

### TEST 4 — Call Agent WITHOUT Key (Should Fail)
```bash
curl -X POST http://localhost:8000/api/notes/generate \
  -H "Content-Type: application/json" \
  -d '{
    "input_text": "Patient has chest pain"
  }'
```

Expected: 401 Unauthorized or 422 Validation Error

---

## Additional Admin Commands

### List All Hospitals
```bash
curl -X GET http://localhost:8000/admin/keys/tenants \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"
```

### List Keys for a Hospital
```bash
curl -X GET http://localhost:8000/admin/keys/list/TENANT_ID \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"
```

### Suspend a Hospital (Instant Kill Switch)
```bash
curl -X PATCH http://localhost:8000/admin/keys/tenants/TENANT_ID/suspend \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"
```

### Revoke a Specific Key
```bash
curl -X POST http://localhost:8000/admin/keys/revoke \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j" \
  -H "Content-Type: application/json" \
  -d '{
    "key_id": "KEY_ID_HERE",
    "reason": "Key compromised"
  }'
```

### View Audit Log
```bash
curl -X GET http://localhost:8000/admin/keys/audit/TENANT_ID \
  -H "X-Admin-Secret: cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"
```

---

## System Status

Check if services are running:
```bash
docker-compose ps
docker-compose logs backend
docker-compose logs db
```

Access the API docs:
- http://localhost:8000/docs
- http://localhost:8000/redoc
