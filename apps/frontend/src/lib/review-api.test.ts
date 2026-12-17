import { reviewApi, ReviewMetricsResponse } from './review-api';
import { apiFetch } from './api';

jest.mock('./api');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

const mockMetrics: ReviewMetricsResponse = {
  startDate: '2026-10-01',
  endDate: '2026-10-07',
  totalPlannedMinutes: 300,
  totalExecutedMinutes: 240,
  totalDeltaMinutes: -60,
  totalPlannedHours: 5.0,
  totalExecutedHours: 4.0,
  totalDeltaHours: -1.0,
  activeDays: 4,
  currentStreakDays: 2,
  longestStreakDays: 5,
  dailyBreakdown: [
    {
      date: '2026-10-01',
      plannedMinutes: 120,
      executedMinutes: 90,
      deltaMinutes: -30,
      plannedHours: 2.0,
      executedHours: 1.5,
      deltaHours: -0.5,
      activeDay: true,
    },
  ],
  projectBreakdown: [
    {
      projectId: '11111111-1111-1111-1111-111111111111',
      projectName: 'Deep Work',
      projectColor: '#0F766E',
      plannedMinutes: 300,
      executedMinutes: 240,
      deltaMinutes: -60,
      plannedHours: 5.0,
      executedHours: 4.0,
      deltaHours: -1.0,
    },
  ],
};

describe('reviewApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should GET /api/metrics/review with startDate and endDate query params and unwrap data', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockMetrics, timestamp: '' } as never);

    const result = await reviewApi.getMetrics('2026-10-01', '2026-10-07');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/metrics/review?startDate=2026-10-01&endDate=2026-10-07'
    );
    expect(result).toEqual(mockMetrics);
  });

  it('should throw when envelope data is null', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: null, timestamp: '' } as never);

    await expect(reviewApi.getMetrics('2026-10-01', '2026-10-07')).rejects.toThrow(
      'Could not load review metrics. Please try again.'
    );
  });
});
