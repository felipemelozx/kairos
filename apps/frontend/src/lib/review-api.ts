import { apiFetch } from './api';

export interface DailyReviewMetric {
  date: string;
  plannedMinutes: number;
  executedMinutes: number;
  deltaMinutes: number;
  plannedHours: number;
  executedHours: number;
  deltaHours: number;
  activeDay: boolean;
}

export interface ProjectReviewMetric {
  projectId: string | null;
  projectName: string;
  projectColor: string;
  plannedMinutes: number;
  executedMinutes: number;
  deltaMinutes: number;
  plannedHours: number;
  executedHours: number;
  deltaHours: number;
}

export interface ReviewMetricsResponse {
  startDate: string;
  endDate: string;
  totalPlannedMinutes: number;
  totalExecutedMinutes: number;
  totalDeltaMinutes: number;
  totalPlannedHours: number;
  totalExecutedHours: number;
  totalDeltaHours: number;
  activeDays: number;
  currentStreakDays: number;
  longestStreakDays: number;
  dailyBreakdown: DailyReviewMetric[];
  projectBreakdown: ProjectReviewMetric[];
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

export const reviewApi = {
  getMetrics: async (startDate: string, endDate: string): Promise<ReviewMetricsResponse> => {
    const query = new URLSearchParams({ startDate, endDate }).toString();
    const response = await apiFetch<ApiEnvelope<ReviewMetricsResponse>>(
      `/api/metrics/review?${query}`
    );
    return ensureData(response.data, 'Could not load review metrics. Please try again.');
  },
};
