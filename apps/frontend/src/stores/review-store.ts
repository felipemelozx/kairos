import { create } from 'zustand';
import { ReviewMetricsResponse, reviewApi } from '@/lib/review-api';

export type ReviewRangePreset = 'today' | 'this_week' | 'last_7_days' | 'this_month';

export interface DateRange {
  startDate: string;
  endDate: string;
}

interface ReviewState {
  preset: ReviewRangePreset;
  startDate: string;
  endDate: string;
  metrics: ReviewMetricsResponse | null;
  ownerId: string | null;
  isLoading: boolean;
  error: string | null;
  setPreset: (preset: ReviewRangePreset, referenceDate?: Date) => void;
  fetchMetrics: (ownerId?: string) => Promise<void>;
  reset: () => void;
}

const LOAD_ERROR = 'Could not load review metrics. Please try again.';

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${padTwo(date.getUTCMonth() + 1)}-${padTwo(date.getUTCDate())}`;
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days)
  );
}

export function getPresetDateRange(
  preset: ReviewRangePreset,
  referenceDate: Date = new Date()
): DateRange {
  const todayUtc = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate()
    )
  );

  switch (preset) {
    case 'today': {
      const iso = formatUtcDate(todayUtc);
      return { startDate: iso, endDate: iso };
    }
    case 'this_week': {
      const dayOfWeek = todayUtc.getUTCDay();
      const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const monday = addUtcDays(todayUtc, -daysSinceMonday);
      const sunday = addUtcDays(monday, 6);
      return {
        startDate: formatUtcDate(monday),
        endDate: formatUtcDate(sunday),
      };
    }
    case 'last_7_days': {
      const start = addUtcDays(todayUtc, -6);
      return {
        startDate: formatUtcDate(start),
        endDate: formatUtcDate(todayUtc),
      };
    }
    case 'this_month': {
      const firstOfMonth = new Date(
        Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), 1)
      );
      const lastOfMonth = new Date(
        Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth() + 1, 0)
      );
      return {
        startDate: formatUtcDate(firstOfMonth),
        endDate: formatUtcDate(lastOfMonth),
      };
    }
  }
}

const initialRange = getPresetDateRange('last_7_days');

export const useReviewStore = create<ReviewState>((set, get) => ({
  preset: 'last_7_days',
  startDate: initialRange.startDate,
  endDate: initialRange.endDate,
  metrics: null,
  ownerId: null,
  isLoading: false,
  error: null,

  setPreset: (preset: ReviewRangePreset, referenceDate?: Date) => {
    const range = getPresetDateRange(preset, referenceDate);
    set({
      preset,
      startDate: range.startDate,
      endDate: range.endDate,
      error: null,
    });
  },

  fetchMetrics: async (ownerId?: string) => {
    if (ownerId && ownerId !== get().ownerId) {
      set({ metrics: null, ownerId, error: null });
    }
    const { startDate, endDate } = get();
    set({ isLoading: true, error: null });
    try {
      const metrics = await reviewApi.getMetrics(startDate, endDate);
      set({ metrics, isLoading: false, ownerId: ownerId ?? get().ownerId });
    } catch (error) {
      set({
        metrics: null,
        isLoading: false,
        error: error instanceof Error ? error.message : LOAD_ERROR,
      });
    }
  },

  reset: () => {
    const defaultRange = getPresetDateRange('last_7_days');
    set({
      preset: 'last_7_days',
      startDate: defaultRange.startDate,
      endDate: defaultRange.endDate,
      metrics: null,
      ownerId: null,
      isLoading: false,
      error: null,
    });
  },
}));
