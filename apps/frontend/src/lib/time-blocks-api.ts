import { apiFetch } from './api';

export interface TimeBlock {
  id: string;
  userId: string;
  title: string;
  startDateTime: string;
  endDateTime: string;
  projectId: string | null;
  seriesId: string | null;
  isOverride: boolean;
  createdAt: string;
}

export type SeriesPatternType = 'DAILY' | 'DAILY_INTERVAL' | 'WEEKLY_WEEKDAYS' | 'SINGLE';

export interface SeriesPattern {
  type: SeriesPatternType;
  interval?: number;
  weekdays?: number[];
  time: string;
  durationMinutes: number;
}

export interface TimeBlockSeries {
  id: string;
  userId: string;
  title: string;
  projectId: string | null;
  startDate: string;
  endDate: string | null;
  pattern: SeriesPattern;
  createdAt: string;
}

export interface CreateTimeBlockData {
  title: string;
  startDateTime: string;
  endDateTime: string;
  projectId?: string | null;
  seriesId?: string | null;
}

export interface UpdateTimeBlockData {
  title?: string;
  startDateTime?: string;
  endDateTime?: string;
  projectId?: string | null;
}

export interface CreateSeriesData {
  title: string;
  projectId?: string | null;
  startDate: string;
  endDate?: string | null;
  pattern: SeriesPattern;
}

export interface UpdateSeriesData {
  effectiveFrom: string;
  title?: string;
  projectId?: string | null;
  endDate?: string | null;
  pattern?: SeriesPattern;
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

export const timeBlocksApi = {
  list: async (from?: string, to?: string): Promise<TimeBlock[]> => {
    const query =
      from && to
        ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
        : '';
    const response = await apiFetch<ApiEnvelope<TimeBlock[]>>(`/api/time-blocks${query}`);
    return response.data ?? [];
  },

  get: async (id: string): Promise<TimeBlock> => {
    const response = await apiFetch<ApiEnvelope<TimeBlock>>(`/api/time-blocks/${id}`);
    return ensureData(response.data, 'Could not load the time block. Please try again.');
  },

  create: async (data: CreateTimeBlockData): Promise<TimeBlock> => {
    const response = await apiFetch<ApiEnvelope<TimeBlock>>('/api/time-blocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return ensureData(response.data, 'Could not create the time block. Please try again.');
  },

  update: async (id: string, data: UpdateTimeBlockData): Promise<TimeBlock> => {
    const response = await apiFetch<ApiEnvelope<TimeBlock>>(`/api/time-blocks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return ensureData(response.data, 'Could not update the time block. Please try again.');
  },

  remove: async (id: string): Promise<void> => {
    await apiFetch(`/api/time-blocks/${id}`, { method: 'DELETE' });
  },
};

export const timeBlockSeriesApi = {
  list: async (): Promise<TimeBlockSeries[]> => {
    const response = await apiFetch<ApiEnvelope<TimeBlockSeries[]>>('/api/time-block-series');
    return response.data ?? [];
  },

  get: async (id: string): Promise<TimeBlockSeries> => {
    const response = await apiFetch<ApiEnvelope<TimeBlockSeries>>(`/api/time-block-series/${id}`);
    return ensureData(response.data, 'Could not load the recurring series. Please try again.');
  },

  create: async (data: CreateSeriesData): Promise<TimeBlockSeries> => {
    const response = await apiFetch<ApiEnvelope<TimeBlockSeries>>('/api/time-block-series', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return ensureData(response.data, 'Could not create the recurring series. Please try again.');
  },

  update: async (id: string, payload: UpdateSeriesData): Promise<TimeBlockSeries> => {
    const response = await apiFetch<ApiEnvelope<TimeBlockSeries>>(
      `/api/time-block-series/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    return ensureData(response.data, 'Could not update the recurring series. Please try again.');
  },

  remove: async (id: string): Promise<void> => {
    await apiFetch(`/api/time-block-series/${id}`, { method: 'DELETE' });
  },
};
