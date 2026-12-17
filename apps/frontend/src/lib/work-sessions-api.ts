import { apiFetch } from './api';

export interface WorkSession {
  id: string;
  userId: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  projectId: string | null;
  timeBlockId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface LogWorkSessionData {
  startedAt: string;
  endedAt: string;
  durationMinutes?: number;
  projectId?: string | null;
  timeBlockId?: string | null;
  notes?: string | null;
}

export interface ListWorkSessionsParams {
  from?: string;
  to?: string;
  projectId?: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  timestamp: string;
}

function ensureData<T>(data: T | null, fallbackMessage: string): T {
  if (data === null || data === undefined) {
    throw new Error(fallbackMessage);
  }
  return data;
}

export const workSessionsApi = {
  logSession: async (data: LogWorkSessionData): Promise<WorkSession> => {
    const response = await apiFetch<ApiEnvelope<WorkSession>>('/api/work-sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return ensureData(response.data, 'Could not log the work session. Please try again.');
  },

  list: async (params?: ListWorkSessionsParams): Promise<WorkSession[]> => {
    const search = new URLSearchParams();
    if (params?.from) {
      search.set('from', params.from);
    }
    if (params?.to) {
      search.set('to', params.to);
    }
    if (params?.projectId) {
      search.set('projectId', params.projectId);
    }
    const query = search.toString();
    const url = query ? `/api/work-sessions?${query}` : '/api/work-sessions';
    const response = await apiFetch<ApiEnvelope<WorkSession[]>>(url);
    return response.data ?? [];
  },

  remove: async (sessionId: string): Promise<void> => {
    await apiFetch(`/api/work-sessions/${sessionId}`, { method: 'DELETE' });
  },
};
