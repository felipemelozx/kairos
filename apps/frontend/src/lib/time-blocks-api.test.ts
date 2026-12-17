import { timeBlocksApi, timeBlockSeriesApi } from './time-blocks-api';
import { apiFetch } from './api';

jest.mock('./api');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

const mockBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Deep Work',
  startDateTime: '2026-10-01T09:00:00Z',
  endDateTime: '2026-10-01T10:30:00Z',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-01T08:00:00Z',
};

const mockSeries = {
  id: 'series-1',
  userId: 'user-1',
  title: 'Morning Study',
  projectId: 'project-1',
  startDate: '2026-10-01',
  endDate: null,
  pattern: {
    type: 'DAILY' as const,
    time: '09:00',
    durationMinutes: 60,
  },
  createdAt: '2026-10-01T08:00:00Z',
};

describe('timeBlocksApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists all time blocks when no range is provided', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: [mockBlock], timestamp: '' } as never);

    const result = await timeBlocksApi.list();

    expect(mockApiFetch).toHaveBeenCalledWith('/api/time-blocks');
    expect(result).toEqual([mockBlock]);
  });

  it('lists time blocks filtered by from and to query parameters', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: [mockBlock], timestamp: '' } as never);

    const result = await timeBlocksApi.list('2026-10-01T00:00:00Z', '2026-10-08T00:00:00Z');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks?from=2026-10-01T00%3A00%3A00Z&to=2026-10-08T00%3A00%3A00Z'
    );
    expect(result).toEqual([mockBlock]);
  });

  it('gets a single time block by id', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockBlock, timestamp: '' } as never);

    const result = await timeBlocksApi.get('block-1');

    expect(mockApiFetch).toHaveBeenCalledWith('/api/time-blocks/block-1');
    expect(result).toEqual(mockBlock);
  });

  it('creates a time block', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockBlock, timestamp: '' } as never);

    const payload = {
      title: 'Deep Work',
      startDateTime: '2026-10-01T09:00:00Z',
      endDateTime: '2026-10-01T10:30:00Z',
      projectId: 'project-1',
    };
    const result = await timeBlocksApi.create(payload);

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(result).toEqual(mockBlock);
  });

  it('updates a time block via PATCH', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockBlock, timestamp: '' } as never);

    const result = await timeBlocksApi.update('block-1', { title: 'Updated' });

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks/block-1',
      expect.objectContaining({
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Updated' }),
      })
    );
    expect(result).toEqual(mockBlock);
  });

  it('deletes a time block via DELETE', async () => {
    mockApiFetch.mockResolvedValue(undefined as never);

    await timeBlocksApi.remove('block-1');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks/block-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});

describe('timeBlockSeriesApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists time block series', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: [mockSeries], timestamp: '' } as never);

    const result = await timeBlockSeriesApi.list();

    expect(mockApiFetch).toHaveBeenCalledWith('/api/time-block-series');
    expect(result).toEqual([mockSeries]);
  });

  it('gets a single time block series by id', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockSeries, timestamp: '' } as never);

    const result = await timeBlockSeriesApi.get('series-1');

    expect(mockApiFetch).toHaveBeenCalledWith('/api/time-block-series/series-1');
    expect(result).toEqual(mockSeries);
  });

  it('creates a recurring series', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockSeries, timestamp: '' } as never);

    const payload = {
      title: 'Morning Study',
      projectId: 'project-1',
      startDate: '2026-10-01',
      pattern: { type: 'DAILY' as const, time: '09:00', durationMinutes: 60 },
    };
    const result = await timeBlockSeriesApi.create(payload);

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-block-series',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(result).toEqual(mockSeries);
  });

  it('updates a recurring series via PATCH', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockSeries, timestamp: '' } as never);

    const payload = {
      effectiveFrom: '2026-10-05',
      title: 'Afternoon Study',
    };
    const result = await timeBlockSeriesApi.update('series-1', payload);

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-block-series/series-1',
      expect.objectContaining({
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(result).toEqual(mockSeries);
  });

  it('deletes a recurring series via DELETE', async () => {
    mockApiFetch.mockResolvedValue(undefined as never);

    await timeBlockSeriesApi.remove('series-1');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-block-series/series-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
