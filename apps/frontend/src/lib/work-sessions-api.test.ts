import { workSessionsApi, WorkSession } from './work-sessions-api';
import { apiFetch } from './api';

jest.mock('./api');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

const mockSession: WorkSession = {
  id: 'session-1',
  userId: 'user-1',
  startedAt: '2026-10-05T09:00:00.000Z',
  endedAt: '2026-10-05T10:00:00.000Z',
  durationMinutes: 60,
  projectId: 'project-1',
  timeBlockId: 'block-1',
  notes: 'Focused sprint',
  createdAt: '2026-10-05T10:00:01.000Z',
};

describe('workSessionsApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs a work session via POST /api/work-sessions', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: mockSession, timestamp: '' } as never);

    const payload = {
      startedAt: '2026-10-05T09:00:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      projectId: 'project-1',
      timeBlockId: 'block-1',
      notes: 'Focused sprint',
    };

    const result = await workSessionsApi.logSession(payload);

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/work-sessions',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(result).toEqual(mockSession);
  });

  it('throws when logSession returns null data', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: null, timestamp: '' } as never);

    await expect(
      workSessionsApi.logSession({
        startedAt: '2026-10-05T09:00:00.000Z',
        endedAt: '2026-10-05T10:00:00.000Z',
      })
    ).rejects.toThrow('Could not log the work session. Please try again.');
  });

  it('lists work sessions without query params when none provided', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: [mockSession], timestamp: '' } as never);

    const result = await workSessionsApi.list();

    expect(mockApiFetch).toHaveBeenCalledWith('/api/work-sessions');
    expect(result).toEqual([mockSession]);
  });

  it('lists work sessions with from, to, and projectId filters', async () => {
    mockApiFetch.mockResolvedValue({ success: true, data: [mockSession], timestamp: '' } as never);

    const result = await workSessionsApi.list({
      from: '2026-10-01T00:00:00Z',
      to: '2026-10-08T00:00:00Z',
      projectId: 'project-1',
    });

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/work-sessions?from=2026-10-01T00%3A00%3A00Z&to=2026-10-08T00%3A00%3A00Z&projectId=project-1'
    );
    expect(result).toEqual([mockSession]);
  });

  it('deletes a work session via DELETE /api/work-sessions/{id}', async () => {
    mockApiFetch.mockResolvedValue(undefined as never);

    await workSessionsApi.remove('session-1');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/work-sessions/session-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
