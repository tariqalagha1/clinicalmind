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
