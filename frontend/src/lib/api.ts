// ClinicalMind AI - API Client
import { supabase } from './supabase'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Not authenticated')
  return {
    'Authorization': `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
  }
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data?: T; error?: string }> {
  try {
    const authHeaders = await getAuthHeaders()
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        ...authHeaders,
        ...options.headers,
      },
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      return { error: (err as { detail?: string }).detail || `API error ${response.status}` }
    }

    const data = await response.json()
    return { data }
  } catch (error) {
    return { error: (error as Error).message }
  }
}

// Auth API
export const authApi = {
  getMe: () => fetchApi('/auth/me'),
}

// Clinical Notes API
export const notesApi = {
  generate: (input: {
    input_text: string
    input_method: 'voice' | 'text'
    patient_context?: object
    existing_medications?: string[]
  }) =>
    fetchApi('/api/notes/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  approve: (noteId: string, approval: object) =>
    fetchApi(`/api/notes/${noteId}/approve`, {
      method: 'POST',
      body: JSON.stringify(approval),
    }),

  getByPatient: (patientId: string) =>
    fetchApi(`/api/notes/patient/${patientId}`),
}

// Lab API
export const labsApi = {
  analyze: (input: {
    patient_id: string
    lab_results: object[]
    prior_results?: object[]
    patient_context?: object
  }) =>
    fetchApi('/api/labs/analyze', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getSummary: (patientId: string) =>
    fetchApi(`/api/labs/patient/${patientId}/summary`),

  getWardBatch: (wardId: string) =>
    fetchApi(`/api/labs/ward/${wardId}/batch`),
}

// Handover API
export const handoverApi = {
  generate: (input: {
    ward: string
    shift: string
    patients: object[]
    nursing_notes?: object
    care_plans?: object
  }) =>
    fetchApi('/api/handovers/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  approve: (handoverId: string, approval: object) =>
    fetchApi(`/api/handovers/${handoverId}/approve`, {
      method: 'POST',
      body: JSON.stringify(approval),
    }),

  getByWard: (wardId: string) =>
    fetchApi(`/api/handovers/ward/${wardId}`),
}

// Billing API
export const billingApi = {
  createCheckout: (input: { plan: string; tenant_id: string }) =>
    fetchApi<{ checkout_url: string; session_id: string }>('/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getSubscription: (tenantId: string) =>
    fetchApi<{
      tenant_id: string
      plan: string
      subscription_status: string
      stripe_subscription_id: string | null
      current_period_end: string | null
      trial_ends_at: string | null
      permissions: string[]
    }>(`/billing/subscription/${tenantId}`),

  openPortal: (tenantId: string) =>
    fetchApi<{ portal_url: string }>('/billing/portal', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: tenantId }),
    }),
}

// Orchestration API
export const orchestrateApi = {
  process: (input: {
    input_text: string
    input_method?: 'voice' | 'text' | 'structured'
    patient_id?: string
  }) =>
    fetchApi('/api/orchestrate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
}

// Admin API — uses X-Admin-Secret header instead of Bearer token
async function fetchAdmin<T>(
  endpoint: string,
  adminSecret: string,
  options: RequestInit = {}
): Promise<{ data?: T; error?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Secret': adminSecret,
        ...options.headers,
      },
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      return { error: (err as { detail?: string }).detail || `API error ${response.status}` }
    }
    const data = await response.json()
    return { data }
  } catch (error) {
    return { error: (error as Error).message }
  }
}

export const adminApi = {
  // Stats
  getStats: (secret: string) =>
    fetchAdmin<{
      total_tenants: number
      active_tenants: number
      total_keys: number
      active_keys: number
      total_api_calls: number
      plan_breakdown: Record<string, number>
    }>('/admin/stats', secret),

  // Tenants
  listTenants: (secret: string) =>
    fetchAdmin<Array<{
      tenant_id: string
      name: string
      name_ar: string
      slug: string
      plan: string
      is_active: boolean
      active_keys: number
      created_at: string
    }>>('/admin/keys/tenants', secret),

  createTenant: (secret: string, body: { name: string; name_ar?: string; slug: string; plan?: string; notes?: string }) =>
    fetchAdmin('/admin/keys/tenants', secret, { method: 'POST', body: JSON.stringify(body) }),

  changePlan: (secret: string, tenantId: string, newPlan: string) =>
    fetchAdmin(`/admin/keys/tenants/${tenantId}/plan?new_plan=${encodeURIComponent(newPlan)}`, secret, { method: 'PATCH' }),

  suspendTenant: (secret: string, tenantId: string) =>
    fetchAdmin(`/admin/keys/tenants/${tenantId}/suspend`, secret, { method: 'PATCH' }),

  reactivateTenant: (secret: string, tenantId: string) =>
    fetchAdmin(`/admin/tenants/${tenantId}/reactivate`, secret, { method: 'PATCH' }),

  // Keys
  listKeys: (secret: string, tenantId: string) =>
    fetchAdmin<Array<{
      key_id: string
      label: string
      key_prefix: string
      permissions: string[]
      is_active: boolean
      calls_total: number
      last_used_at: string
      expires_at: string
      created_at: string
    }>>(`/admin/keys/list/${tenantId}`, secret),

  generateKey: (secret: string, body: { tenant_id: string; label: string; expires_days?: number }) =>
    fetchAdmin<{ key_id: string; raw_key: string; key_prefix: string; permissions: string[]; warning: string }>(
      '/admin/keys/generate', secret, { method: 'POST', body: JSON.stringify(body) }
    ),

  revokeKey: (secret: string, keyId: string, reason?: string) =>
    fetchAdmin('/admin/keys/revoke', secret, { method: 'POST', body: JSON.stringify({ key_id: keyId, reason }) }),

  rotateKey: (secret: string, keyId: string) =>
    fetchAdmin<{ status: string; old_key_id: string; new_key_id: string; raw_key: string }>(
      `/admin/keys/${keyId}/rotate`, secret, { method: 'POST' }
    ),

  suspendKey: (secret: string, keyId: string, reason?: string) =>
    fetchAdmin(`/admin/keys/${keyId}/suspend?reason=${encodeURIComponent(reason || '')}`, secret, { method: 'POST' }),

  reactivateKey: (secret: string, keyId: string) =>
    fetchAdmin(`/admin/keys/${keyId}/reactivate`, secret, { method: 'POST' }),

  extendExpiry: (secret: string, keyId: string, additionalDays: number) =>
    fetchAdmin(`/admin/keys/${keyId}/extend-expiry`, secret, {
      method: 'POST',
      body: JSON.stringify({ additional_days: additionalDays }),
    }),

  getAuditLog: (secret: string, tenantId: string) =>
    fetchAdmin<Array<{ action: string; detail: string; timestamp: string }>>(`/admin/keys/audit/${tenantId}`, secret),
}
