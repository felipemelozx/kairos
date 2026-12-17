import {
  addDays,
  addMonths,
  addWeeks,
  format,
  parseISO,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { create } from 'zustand';
import {
  CreateSeriesData,
  CreateTimeBlockData,
  SeriesPattern,
  TimeBlock,
  TimeBlockSeries,
  UpdateTimeBlockData,
  timeBlockSeriesApi,
  timeBlocksApi,
} from '@/lib/time-blocks-api';

export type CalendarViewMode = 'today' | 'week' | 'month';

export interface UpdateThisAndFutureData {
  effectiveFrom?: string;
  title?: string;
  projectId?: string | null;
  endDate?: string | null;
  pattern?: SeriesPattern;
}

interface DateRange {
  from: string;
  to: string;
}

interface CalendarState {
  viewMode: CalendarViewMode;
  /** Serializable local calendar date in YYYY-MM-DD format. */
  selectedDate: string;
  blocks: TimeBlock[];
  series: TimeBlockSeries[];
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  lastRange: DateRange | null;
  setViewMode: (mode: CalendarViewMode) => void;
  setSelectedDate: (date: string | Date) => void;
  navigatePrevious: () => void;
  navigateNext: () => void;
  navigateToday: () => void;
  fetchRange: (from: string, to: string) => Promise<void>;
  fetchSeries: () => Promise<void>;
  createSingleBlock: (data: CreateTimeBlockData) => Promise<TimeBlock>;
  createRecurringSeries: (data: CreateSeriesData) => Promise<TimeBlockSeries>;
  updateOccurrenceOnly: (blockId: string, data: UpdateTimeBlockData) => Promise<TimeBlock>;
  deleteOccurrenceOnly: (blockId: string) => Promise<void>;
  updateThisAndFuture: (
    block: TimeBlock,
    seriesItem: TimeBlockSeries,
    data: UpdateThisAndFutureData
  ) => Promise<TimeBlockSeries>;
  deleteThisAndFuture: (block: TimeBlock, seriesItem: TimeBlockSeries) => Promise<void>;
  reset: () => void;
}

const LOAD_ERROR = 'Could not load calendar blocks. Please try again.';

function getTodayDateString(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

function normalizeDateString(date: string | Date): string {
  if (date instanceof Date) {
    return format(date, 'yyyy-MM-dd');
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }
  return format(parseISO(date), 'yyyy-MM-dd');
}

function sortBlocks(blocks: TimeBlock[]): TimeBlock[] {
  return [...blocks].sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
}

async function refreshCalendarData(lastRange: DateRange | null): Promise<{
  blocks: TimeBlock[];
  series: TimeBlockSeries[];
}> {
  const [blocks, series] = await Promise.all([
    lastRange ? timeBlocksApi.list(lastRange.from, lastRange.to) : timeBlocksApi.list(),
    timeBlockSeriesApi.list(),
  ]);
  return { blocks, series };
}

export const useCalendarStore = create<CalendarState>((set, get) => ({
  viewMode: 'week',
  selectedDate: getTodayDateString(),
  blocks: [],
  series: [],
  isLoading: false,
  isSubmitting: false,
  error: null,
  lastRange: null,

  setViewMode: (mode) => {
    set({ viewMode: mode });
  },

  setSelectedDate: (date) => {
    set({ selectedDate: normalizeDateString(date) });
  },

  navigatePrevious: () => {
    const { viewMode, selectedDate } = get();
    const current = parseISO(selectedDate);
    const next =
      viewMode === 'today'
        ? subDays(current, 1)
        : viewMode === 'week'
          ? subWeeks(current, 1)
          : subMonths(current, 1);
    set({ selectedDate: format(next, 'yyyy-MM-dd') });
  },

  navigateNext: () => {
    const { viewMode, selectedDate } = get();
    const current = parseISO(selectedDate);
    const next =
      viewMode === 'today'
        ? addDays(current, 1)
        : viewMode === 'week'
          ? addWeeks(current, 1)
          : addMonths(current, 1);
    set({ selectedDate: format(next, 'yyyy-MM-dd') });
  },

  navigateToday: () => {
    set({ selectedDate: getTodayDateString() });
  },

  fetchRange: async (from, to) => {
    set({ isLoading: true, error: null, lastRange: { from, to } });
    try {
      const blocks = await timeBlocksApi.list(from, to);
      set({ blocks, isLoading: false });
    } catch (error) {
      set({
        blocks: [],
        isLoading: false,
        error: error instanceof Error ? error.message : LOAD_ERROR,
      });
    }
  },

  fetchSeries: async () => {
    try {
      const series = await timeBlockSeriesApi.list();
      set({ series });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : LOAD_ERROR,
      });
    }
  },

  createSingleBlock: async (data) => {
    set({ isSubmitting: true });
    try {
      const created = await timeBlocksApi.create(data);
      set((state) => ({
        blocks: sortBlocks([...state.blocks, created]),
        isSubmitting: false,
      }));
      return created;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  createRecurringSeries: async (data) => {
    set({ isSubmitting: true });
    try {
      const created = await timeBlockSeriesApi.create(data);
      const { lastRange } = get();
      const blocks = lastRange
        ? await timeBlocksApi.list(lastRange.from, lastRange.to)
        : await timeBlocksApi.list();
      set((state) => ({
        series: [...state.series, created],
        blocks,
        isSubmitting: false,
      }));
      return created;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  updateOccurrenceOnly: async (blockId, data) => {
    set({ isSubmitting: true });
    try {
      const updated = await timeBlocksApi.update(blockId, data);
      set((state) => ({
        blocks: sortBlocks(
          state.blocks.map((item) => (item.id === blockId ? updated : item))
        ),
        isSubmitting: false,
      }));
      return updated;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  deleteOccurrenceOnly: async (blockId) => {
    set({ isSubmitting: true });
    try {
      await timeBlocksApi.remove(blockId);
      set((state) => ({
        blocks: state.blocks.filter((item) => item.id !== blockId),
        isSubmitting: false,
      }));
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  updateThisAndFuture: async (block, seriesItem, data) => {
    set({ isSubmitting: true });
    try {
      const effectiveFrom = data.effectiveFrom ?? block.startDateTime.slice(0, 10);
      let result: TimeBlockSeries;
      if (effectiveFrom <= seriesItem.startDate) {
        await timeBlockSeriesApi.remove(seriesItem.id);
        result = await timeBlockSeriesApi.create({
          title: data.title ?? seriesItem.title,
          projectId: data.projectId !== undefined ? data.projectId : seriesItem.projectId,
          startDate: effectiveFrom,
          endDate: data.endDate !== undefined ? data.endDate : seriesItem.endDate,
          pattern: data.pattern ?? seriesItem.pattern,
        });
      } else {
        result = await timeBlockSeriesApi.update(seriesItem.id, {
          effectiveFrom,
          title: data.title,
          projectId: data.projectId,
          endDate: data.endDate,
          pattern: data.pattern,
        });
      }
      const refreshed = await refreshCalendarData(get().lastRange);
      set({
        blocks: refreshed.blocks,
        series: refreshed.series,
        isSubmitting: false,
      });
      return result;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  deleteThisAndFuture: async (_block, seriesItem) => {
    set({ isSubmitting: true });
    try {
      await timeBlockSeriesApi.remove(seriesItem.id);
      const refreshed = await refreshCalendarData(get().lastRange);
      set({
        blocks: refreshed.blocks,
        series: refreshed.series,
        isSubmitting: false,
      });
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  reset: () => {
    set({
      viewMode: 'week',
      selectedDate: getTodayDateString(),
      blocks: [],
      series: [],
      isLoading: false,
      isSubmitting: false,
      error: null,
      lastRange: null,
    });
  },
}));
