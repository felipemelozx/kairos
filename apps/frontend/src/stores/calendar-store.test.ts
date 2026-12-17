import {
  TimeBlock,
  TimeBlockSeries,
  timeBlockSeriesApi,
  timeBlocksApi,
} from '@/lib/time-blocks-api';
import { useCalendarStore } from './calendar-store';

jest.mock('@/lib/time-blocks-api');

const mockTimeBlocksApi = timeBlocksApi as jest.Mocked<typeof timeBlocksApi>;
const mockSeriesApi = timeBlockSeriesApi as jest.Mocked<typeof timeBlockSeriesApi>;

const mockBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Deep Work',
  startDateTime: '2026-10-05T09:00:00Z',
  endDateTime: '2026-10-05T10:00:00Z',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-01T08:00:00Z',
};

const mockSeries: TimeBlockSeries = {
  id: 'series-1',
  userId: 'user-1',
  title: 'Daily Standup',
  projectId: 'project-1',
  startDate: '2026-10-01',
  endDate: null,
  pattern: {
    type: 'DAILY',
    time: '09:00',
    durationMinutes: 30,
  },
  createdAt: '2026-10-01T08:00:00Z',
};

const mockSeriesBlock: TimeBlock = {
  ...mockBlock,
  id: 'block-series-1',
  title: 'Daily Standup',
  startDateTime: '2026-10-05T09:00:00Z',
  endDateTime: '2026-10-05T09:30:00Z',
  seriesId: 'series-1',
};

describe('useCalendarStore', () => {
  beforeEach(() => {
    useCalendarStore.getState().reset();
    jest.clearAllMocks();
  });

  describe('navigation and view mode', () => {
    it('navigates previous and next by day, week, and month', () => {
      useCalendarStore.getState().setSelectedDate('2026-10-10');

      useCalendarStore.getState().setViewMode('today');
      useCalendarStore.getState().navigateNext();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-10-11');
      useCalendarStore.getState().navigatePrevious();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-10-10');

      useCalendarStore.getState().setViewMode('week');
      useCalendarStore.getState().navigateNext();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-10-17');
      useCalendarStore.getState().navigatePrevious();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-10-10');

      useCalendarStore.getState().setViewMode('month');
      useCalendarStore.getState().navigateNext();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-11-10');
      useCalendarStore.getState().navigatePrevious();
      expect(useCalendarStore.getState().selectedDate).toBe('2026-10-10');
    });

    it('navigateToday resets selectedDate to today', () => {
      useCalendarStore.getState().setSelectedDate('2020-01-01');
      useCalendarStore.getState().navigateToday();
      expect(useCalendarStore.getState().selectedDate).not.toBe('2020-01-01');
    });
  });

  describe('fetchRange and fetchSeries', () => {
    it('fetches blocks in range and clears errors', async () => {
      useCalendarStore.setState({ error: 'stale error' });
      mockTimeBlocksApi.list.mockResolvedValue([mockBlock]);

      await useCalendarStore
        .getState()
        .fetchRange('2026-10-01T00:00:00Z', '2026-10-08T00:00:00Z');

      expect(mockTimeBlocksApi.list).toHaveBeenCalledWith(
        '2026-10-01T00:00:00Z',
        '2026-10-08T00:00:00Z'
      );
      expect(useCalendarStore.getState().blocks).toEqual([mockBlock]);
      expect(useCalendarStore.getState().error).toBeNull();
      expect(useCalendarStore.getState().isLoading).toBe(false);
    });

    it('clears blocks and sets error when fetchRange fails', async () => {
      useCalendarStore.setState({ blocks: [mockBlock] });
      mockTimeBlocksApi.list.mockRejectedValue(new Error('Network error'));

      await useCalendarStore
        .getState()
        .fetchRange('2026-10-01T00:00:00Z', '2026-10-08T00:00:00Z');

      expect(useCalendarStore.getState().blocks).toEqual([]);
      expect(useCalendarStore.getState().error).toBe('Network error');
      expect(useCalendarStore.getState().isLoading).toBe(false);
    });

    it('fetches series list', async () => {
      mockSeriesApi.list.mockResolvedValue([mockSeries]);

      await useCalendarStore.getState().fetchSeries();

      expect(mockSeriesApi.list).toHaveBeenCalled();
      expect(useCalendarStore.getState().series).toEqual([mockSeries]);
    });
  });

  describe('mutations', () => {
    it('creates a single block and sorts blocks', async () => {
      mockTimeBlocksApi.create.mockResolvedValue(mockBlock);

      const result = await useCalendarStore.getState().createSingleBlock({
        title: 'Deep Work',
        startDateTime: mockBlock.startDateTime,
        endDateTime: mockBlock.endDateTime,
        projectId: 'project-1',
      });

      expect(result).toEqual(mockBlock);
      expect(useCalendarStore.getState().blocks).toEqual([mockBlock]);
      expect(useCalendarStore.getState().isSubmitting).toBe(false);
    });

    it('creates a recurring series and refreshes blocks for lastRange', async () => {
      useCalendarStore.setState({
        lastRange: { from: '2026-10-01T00:00:00Z', to: '2026-10-08T00:00:00Z' },
      });
      mockSeriesApi.create.mockResolvedValue(mockSeries);
      mockTimeBlocksApi.list.mockResolvedValue([mockSeriesBlock]);

      const result = await useCalendarStore.getState().createRecurringSeries({
        title: 'Daily Standup',
        projectId: 'project-1',
        startDate: '2026-10-01',
        pattern: { type: 'DAILY', time: '09:00', durationMinutes: 30 },
      });

      expect(result).toEqual(mockSeries);
      expect(mockTimeBlocksApi.list).toHaveBeenCalledWith(
        '2026-10-01T00:00:00Z',
        '2026-10-08T00:00:00Z'
      );
      expect(useCalendarStore.getState().series).toEqual([mockSeries]);
      expect(useCalendarStore.getState().blocks).toEqual([mockSeriesBlock]);
    });

    it('updates a single occurrence only (override)', async () => {
      const overridden: TimeBlock = {
        ...mockSeriesBlock,
        title: 'Override Standup',
        seriesId: null,
        isOverride: true,
      };
      useCalendarStore.setState({ blocks: [mockSeriesBlock] });
      mockTimeBlocksApi.update.mockResolvedValue(overridden);

      const result = await useCalendarStore
        .getState()
        .updateOccurrenceOnly(mockSeriesBlock.id, { title: 'Override Standup' });

      expect(mockTimeBlocksApi.update).toHaveBeenCalledWith(mockSeriesBlock.id, {
        title: 'Override Standup',
      });
      expect(result).toEqual(overridden);
      expect(useCalendarStore.getState().blocks).toEqual([overridden]);
    });

    it('deletes a single occurrence only', async () => {
      useCalendarStore.setState({ blocks: [mockSeriesBlock, mockBlock] });
      mockTimeBlocksApi.remove.mockResolvedValue(undefined);

      await useCalendarStore.getState().deleteOccurrenceOnly(mockSeriesBlock.id);

      expect(mockTimeBlocksApi.remove).toHaveBeenCalledWith(mockSeriesBlock.id);
      expect(useCalendarStore.getState().blocks).toEqual([mockBlock]);
    });

    it('updates this and future occurrences via PATCH when effectiveFrom > series.startDate', async () => {
      const splitSeries: TimeBlockSeries = {
        ...mockSeries,
        id: 'series-2',
        startDate: '2026-10-05',
        title: 'Updated Standup',
      };
      useCalendarStore.setState({
        lastRange: { from: '2026-10-01T00:00:00Z', to: '2026-10-08T00:00:00Z' },
        blocks: [mockSeriesBlock],
        series: [mockSeries],
      });
      mockSeriesApi.update.mockResolvedValue(splitSeries);
      mockTimeBlocksApi.list.mockResolvedValue([{ ...mockSeriesBlock, title: 'Updated Standup' }]);
      mockSeriesApi.list.mockResolvedValue([mockSeries, splitSeries]);

      const result = await useCalendarStore
        .getState()
        .updateThisAndFuture(mockSeriesBlock, mockSeries, { title: 'Updated Standup' });

      expect(mockSeriesApi.update).toHaveBeenCalledWith('series-1', {
        effectiveFrom: '2026-10-05',
        title: 'Updated Standup',
        projectId: undefined,
        endDate: undefined,
        pattern: undefined,
      });
      expect(mockSeriesApi.remove).not.toHaveBeenCalled();
      expect(result).toEqual(splitSeries);
      expect(useCalendarStore.getState().series).toEqual([mockSeries, splitSeries]);
    });

    it('replaces series via remove + create when effectiveFrom <= series.startDate', async () => {
      const firstOccurrence: TimeBlock = {
        ...mockSeriesBlock,
        startDateTime: '2026-10-01T09:00:00Z',
        endDateTime: '2026-10-01T09:30:00Z',
      };
      const recreatedSeries: TimeBlockSeries = {
        ...mockSeries,
        id: 'series-new',
        title: 'Replaced Standup',
      };
      useCalendarStore.setState({
        blocks: [firstOccurrence],
        series: [mockSeries],
      });
      mockSeriesApi.remove.mockResolvedValue(undefined);
      mockSeriesApi.create.mockResolvedValue(recreatedSeries);
      mockTimeBlocksApi.list.mockResolvedValue([{ ...firstOccurrence, title: 'Replaced Standup' }]);
      mockSeriesApi.list.mockResolvedValue([recreatedSeries]);

      const result = await useCalendarStore
        .getState()
        .updateThisAndFuture(firstOccurrence, mockSeries, { title: 'Replaced Standup' });

      expect(mockSeriesApi.remove).toHaveBeenCalledWith('series-1');
      expect(mockSeriesApi.create).toHaveBeenCalledWith({
        title: 'Replaced Standup',
        projectId: 'project-1',
        startDate: '2026-10-01',
        endDate: null,
        pattern: mockSeries.pattern,
      });
      expect(mockSeriesApi.update).not.toHaveBeenCalled();
      expect(result).toEqual(recreatedSeries);
    });

    it('deletes this and future occurrences by removing series and refreshing', async () => {
      useCalendarStore.setState({
        lastRange: { from: '2026-10-01T00:00:00Z', to: '2026-10-08T00:00:00Z' },
        blocks: [mockSeriesBlock],
        series: [mockSeries],
      });
      mockSeriesApi.remove.mockResolvedValue(undefined);
      mockTimeBlocksApi.list.mockResolvedValue([]);
      mockSeriesApi.list.mockResolvedValue([]);

      await useCalendarStore.getState().deleteThisAndFuture(mockSeriesBlock, mockSeries);

      expect(mockSeriesApi.remove).toHaveBeenCalledWith('series-1');
      expect(useCalendarStore.getState().blocks).toEqual([]);
      expect(useCalendarStore.getState().series).toEqual([]);
    });
  });
});
