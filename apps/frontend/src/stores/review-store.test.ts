import { reviewApi, ReviewMetricsResponse } from '@/lib/review-api';
import { getPresetDateRange, useReviewStore } from './review-store';

jest.mock('@/lib/review-api');

const mockReviewApi = reviewApi as jest.Mocked<typeof reviewApi>;

const mockMetrics: ReviewMetricsResponse = {
  startDate: '2026-10-04',
  endDate: '2026-10-10',
  totalPlannedMinutes: 240,
  totalExecutedMinutes: 300,
  totalDeltaMinutes: 60,
  totalPlannedHours: 4.0,
  totalExecutedHours: 5.0,
  totalDeltaHours: 1.0,
  activeDays: 5,
  currentStreakDays: 3,
  longestStreakDays: 6,
  dailyBreakdown: [],
  projectBreakdown: [],
};

describe('reviewStore', () => {
  beforeEach(() => {
    useReviewStore.getState().reset();
    jest.clearAllMocks();
  });

  describe('getPresetDateRange', () => {
    const reference = new Date('2026-10-08T15:30:00Z'); // Thursday

    it('should compute today range in UTC', () => {
      expect(getPresetDateRange('today', reference)).toEqual({
        startDate: '2026-10-08',
        endDate: '2026-10-08',
      });
    });

    it('should compute this_week Monday-to-Sunday range in UTC', () => {
      expect(getPresetDateRange('this_week', reference)).toEqual({
        startDate: '2026-10-05',
        endDate: '2026-10-11',
      });

      const sunday = new Date('2026-10-11T23:00:00Z');
      expect(getPresetDateRange('this_week', sunday)).toEqual({
        startDate: '2026-10-05',
        endDate: '2026-10-11',
      });
    });

    it('should compute last_7_days inclusive ending today in UTC', () => {
      expect(getPresetDateRange('last_7_days', reference)).toEqual({
        startDate: '2026-10-02',
        endDate: '2026-10-08',
      });
    });

    it('should compute this_month range in UTC', () => {
      expect(getPresetDateRange('this_month', reference)).toEqual({
        startDate: '2026-10-01',
        endDate: '2026-10-31',
      });
    });
  });

  it('should default preset to last_7_days', () => {
    expect(useReviewStore.getState().preset).toBe('last_7_days');
  });

  it('should update preset and date range on setPreset', () => {
    const reference = new Date('2026-10-08T10:00:00Z');
    useReviewStore.setState({ error: 'old error' });

    useReviewStore.getState().setPreset('this_month', reference);

    expect(useReviewStore.getState().preset).toBe('this_month');
    expect(useReviewStore.getState().startDate).toBe('2026-10-01');
    expect(useReviewStore.getState().endDate).toBe('2026-10-31');
    expect(useReviewStore.getState().error).toBeNull();
  });

  it('should fetch metrics successfully and clear error', async () => {
    useReviewStore.setState({
      startDate: '2026-10-04',
      endDate: '2026-10-10',
      error: 'stale error',
    });
    mockReviewApi.getMetrics.mockResolvedValue(mockMetrics);

    await useReviewStore.getState().fetchMetrics('user-1');

    expect(mockReviewApi.getMetrics).toHaveBeenCalledWith('2026-10-04', '2026-10-10');
    expect(useReviewStore.getState().metrics).toEqual(mockMetrics);
    expect(useReviewStore.getState().error).toBeNull();
    expect(useReviewStore.getState().isLoading).toBe(false);
    expect(useReviewStore.getState().ownerId).toBe('user-1');
  });

  it('should clear stale metrics and set error on failure', async () => {
    useReviewStore.setState({
      startDate: '2026-10-04',
      endDate: '2026-10-10',
      metrics: mockMetrics,
    });
    mockReviewApi.getMetrics.mockRejectedValue(new Error('Network down'));

    await useReviewStore.getState().fetchMetrics('user-1');

    expect(useReviewStore.getState().metrics).toBeNull();
    expect(useReviewStore.getState().error).toBe('Network down');
    expect(useReviewStore.getState().isLoading).toBe(false);
  });

  it('should clear previous user metrics when ownerId changes', async () => {
    useReviewStore.setState({ ownerId: 'user-1', metrics: mockMetrics });
    mockReviewApi.getMetrics.mockRejectedValue(new Error('Failed'));

    await useReviewStore.getState().fetchMetrics('user-2');

    expect(useReviewStore.getState().metrics).toBeNull();
    expect(useReviewStore.getState().ownerId).toBe('user-2');
  });
});
