import { TimeBlock } from '@/lib/time-blocks-api';
import { WorkSession, workSessionsApi } from '@/lib/work-sessions-api';
import { useTimerStore } from './timer-store';

jest.mock('@/lib/work-sessions-api');

const mockWorkSessionsApi = workSessionsApi as jest.Mocked<typeof workSessionsApi>;

const sampleBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Deep Work',
  startDateTime: '2026-10-05T09:00:00.000Z',
  endDateTime: '2026-10-05T10:00:00.000Z',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-05T08:00:00.000Z',
};

const loggedBlockSession: WorkSession = {
  id: 'session-1',
  userId: 'user-1',
  startedAt: '2026-10-05T09:15:00.000Z',
  endedAt: '2026-10-05T10:00:00.000Z',
  durationMinutes: 45,
  projectId: 'project-1',
  timeBlockId: 'block-1',
  notes: 'Completed core API',
  createdAt: '2026-10-05T10:00:01.000Z',
};

const loggedOvertimeSession: WorkSession = {
  id: 'session-2',
  userId: 'user-1',
  startedAt: '2026-10-05T10:00:00.000Z',
  endedAt: '2026-10-05T10:30:00.000Z',
  durationMinutes: 30,
  projectId: 'project-1',
  timeBlockId: null,
  notes: 'Overtime: Completed core API',
  createdAt: '2026-10-05T10:00:02.000Z',
};

describe('useTimerStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    useTimerStore.getState().reset();
  });

  it('starts a timer for an active block and persists it to sessionStorage', () => {
    const startMs = Date.parse('2026-10-05T09:15:00.000Z');
    useTimerStore.getState().startTimer(sampleBlock, startMs);

    const state = useTimerStore.getState();
    expect(state.activeTimer).toEqual({
      timeBlockId: 'block-1',
      title: 'Deep Work',
      projectId: 'project-1',
      blockStartDateTime: '2026-10-05T09:00:00.000Z',
      blockEndDateTime: '2026-10-05T10:00:00.000Z',
      startedAt: '2026-10-05T09:15:00.000Z',
    });
    expect(state.elapsedSeconds).toBe(0);
    expect(state.completedPrompt).toBeNull();
    expect(window.sessionStorage.getItem('kairos.activeTimer')).not.toBeNull();
  });

  it('opens completedPrompt for immediate overtime when starting a block that already ended', () => {
    const afterEndMs = Date.parse('2026-10-05T10:15:00.000Z');
    useTimerStore.getState().startTimer(sampleBlock, afterEndMs);

    const state = useTimerStore.getState();
    expect(state.activeTimer).toBeNull();
    expect(state.completedPrompt).toEqual({
      timeBlockId: 'block-1',
      title: 'Deep Work',
      projectId: 'project-1',
      startedAt: '2026-10-05T10:00:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      autoStopped: true,
    });
    expect(window.sessionStorage.getItem('kairos.activeTimer')).toBeNull();
  });

  it('updates elapsedSeconds on tick and auto-stops at blockEndDateTime', () => {
    const startMs = Date.parse('2026-10-05T09:15:00.000Z');
    useTimerStore.getState().startTimer(sampleBlock, startMs);

    useTimerStore.getState().tick(Date.parse('2026-10-05T09:20:30.000Z'));
    expect(useTimerStore.getState().elapsedSeconds).toBe(330);
    expect(useTimerStore.getState().activeTimer).not.toBeNull();

    // Auto-stop at or after block end
    useTimerStore.getState().tick(Date.parse('2026-10-05T10:05:00.000Z'));
    const state = useTimerStore.getState();
    expect(state.activeTimer).toBeNull();
    expect(state.elapsedSeconds).toBe(2700);
    expect(state.completedPrompt).toEqual({
      timeBlockId: 'block-1',
      title: 'Deep Work',
      projectId: 'project-1',
      startedAt: '2026-10-05T09:15:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      autoStopped: true,
    });
    expect(window.sessionStorage.getItem('kairos.activeTimer')).toBeNull();
  });

  it('stops timer manually before block end and clamps endedAt', () => {
    const startMs = Date.parse('2026-10-05T09:15:00.000Z');
    useTimerStore.getState().startTimer(sampleBlock, startMs);

    useTimerStore.getState().stopTimerManually(Date.parse('2026-10-05T09:45:00.000Z'));
    const state = useTimerStore.getState();
    expect(state.activeTimer).toBeNull();
    expect(state.elapsedSeconds).toBe(1800);
    expect(state.completedPrompt).toEqual({
      timeBlockId: 'block-1',
      title: 'Deep Work',
      projectId: 'project-1',
      startedAt: '2026-10-05T09:15:00.000Z',
      endedAt: '2026-10-05T09:45:00.000Z',
      autoStopped: false,
    });
  });

  it('hydrates from sessionStorage and immediately auto-stops if block ended while away', () => {
    window.sessionStorage.setItem(
      'kairos.activeTimer',
      JSON.stringify({
        timeBlockId: 'block-1',
        title: 'Deep Work',
        projectId: 'project-1',
        blockStartDateTime: '2026-10-05T09:00:00.000Z',
        blockEndDateTime: '2026-10-05T10:00:00.000Z',
        startedAt: '2026-10-05T09:30:00.000Z',
      })
    );

    useTimerStore.getState().hydrateFromStorage(Date.parse('2026-10-05T11:00:00.000Z'));

    const state = useTimerStore.getState();
    expect(state.activeTimer).toBeNull();
    expect(state.elapsedSeconds).toBe(1800);
    expect(state.completedPrompt).toEqual({
      timeBlockId: 'block-1',
      title: 'Deep Work',
      projectId: 'project-1',
      startedAt: '2026-10-05T09:30:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      autoStopped: true,
    });
  });

  it('submits block session and orphan overtime session when extraOvertimeMinutes > 0', async () => {
    mockWorkSessionsApi.logSession
      .mockResolvedValueOnce(loggedBlockSession)
      .mockResolvedValueOnce(loggedOvertimeSession);

    useTimerStore.getState().startTimer(sampleBlock, Date.parse('2026-10-05T09:15:00.000Z'));
    useTimerStore.getState().tick(Date.parse('2026-10-05T10:00:00.000Z'));

    const result = await useTimerStore.getState().submitCompletedSession({
      notes: 'Completed core API',
      extraOvertimeMinutes: 30,
    });

    expect(mockWorkSessionsApi.logSession).toHaveBeenNthCalledWith(1, {
      startedAt: '2026-10-05T09:15:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      projectId: 'project-1',
      timeBlockId: 'block-1',
      notes: 'Completed core API',
    });
    expect(mockWorkSessionsApi.logSession).toHaveBeenNthCalledWith(2, {
      startedAt: '2026-10-05T10:00:00.000Z',
      endedAt: '2026-10-05T10:30:00.000Z',
      durationMinutes: 30,
      projectId: 'project-1',
      timeBlockId: null,
      notes: 'Overtime: Completed core API',
    });
    expect(result).toEqual(loggedOvertimeSession);
    expect(useTimerStore.getState().completedPrompt).toBeNull();
    expect(useTimerStore.getState().lastLoggedSession).toEqual(loggedOvertimeSession);
    expect(useTimerStore.getState().error).toBeNull();
  });

  it('logs only orphan overtime session when block had already ended', async () => {
    mockWorkSessionsApi.logSession.mockResolvedValueOnce(loggedOvertimeSession);

    useTimerStore.getState().startTimer(sampleBlock, Date.parse('2026-10-05T10:10:00.000Z'));

    await useTimerStore.getState().submitCompletedSession({
      extraOvertimeMinutes: 30,
    });

    expect(mockWorkSessionsApi.logSession).toHaveBeenCalledTimes(1);
    expect(mockWorkSessionsApi.logSession).toHaveBeenCalledWith({
      startedAt: '2026-10-05T10:00:00.000Z',
      endedAt: '2026-10-05T10:30:00.000Z',
      durationMinutes: 30,
      projectId: 'project-1',
      timeBlockId: null,
      notes: 'Overtime session',
    });
  });

  it('preserves completedPrompt and sets error when submission fails', async () => {
    mockWorkSessionsApi.logSession.mockRejectedValueOnce(new Error('Network error'));

    useTimerStore.getState().startTimer(sampleBlock, Date.parse('2026-10-05T09:15:00.000Z'));
    useTimerStore.getState().stopTimerManually(Date.parse('2026-10-05T09:45:00.000Z'));

    const result = await useTimerStore.getState().submitCompletedSession({ notes: 'Work' });

    expect(result).toBeNull();
    expect(useTimerStore.getState().completedPrompt).not.toBeNull();
    expect(useTimerStore.getState().isSubmitting).toBe(false);
    expect(useTimerStore.getState().error).toBe('Network error');
  });

  it('discards completedPrompt and resets store cleanly', () => {
    useTimerStore.getState().startTimer(sampleBlock, Date.parse('2026-10-05T09:15:00.000Z'));
    useTimerStore.getState().stopTimerManually(Date.parse('2026-10-05T09:45:00.000Z'));

    useTimerStore.getState().discardCompletedPrompt();
    expect(useTimerStore.getState().completedPrompt).toBeNull();

    useTimerStore.getState().startTimer(sampleBlock, Date.parse('2026-10-05T09:15:00.000Z'));
    useTimerStore.getState().reset();
    expect(useTimerStore.getState().activeTimer).toBeNull();
    expect(window.sessionStorage.getItem('kairos.activeTimer')).toBeNull();
  });
});
