// ClinicalMind AI - API Client
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      return { error };
    }

    const data = await response.json();
    return { data };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

// Auth API
export const authApi = {
  login: (email: string, password: string) =>
    fetchApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  
  getMe: () =>
    fetchApi('/auth/me'),
};

// Clinical Notes API
export const notesApi = {
  generate: (input: {
    input_text: string;
    input_method: 'voice' | 'text';
    patient_context?: object;
    existing_medications?: string[];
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
};

// Lab API
export const labsApi = {
  analyze: (input: {
    patient_id: string;
    lab_results: object[];
    prior_results?: object[];
    patient_context?: object;
  }) =>
    fetchApi('/api/labs/analyze', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  
  getSummary: (patientId: string) =>
    fetchApi(`/api/labs/patient/${patientId}/summary`),
  
  getWardBatch: (wardId: string) =>
    fetchApi(`/api/labs/ward/${wardId}/batch`),
};

// Handover API
export const handoverApi = {
  generate: (input: {
    ward: string;
    shift: string;
    patients: object[];
    nursing_notes?: object;
    care_plans?: object;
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
};

// Orchestration API
export const orchestrateApi = {
  process: (input: {
    input_text: string;
    input_method?: 'voice' | 'text' | 'structured';
    patient_id?: string;
  }) =>
    fetchApi('/api/orchestrate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
