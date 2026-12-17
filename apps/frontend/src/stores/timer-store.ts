import { create } from 'zustand';
import { TimeBlock } from '@/lib/time-blocks-api';
import { WorkSession, workSessionsApi } from '@/lib/work-sessions-api';

const STORAGE_KEY = 'kairos.activeTimer';

export interface ActiveTimer {
  timeBlockId: string;
  title: string;
  projectId: string | null;
  blockStartDateTime: string;
  blockEndDateTime: string;
  startedAt: string;
}

export interface CompletedTimerPrompt {
  timeBlockId: string;
  title: string;
  projectId: string | null;
  startedAt: string;
  endedAt: string;
  autoStopped: boolean;
}

export interface SubmitCompletedSessionOptions {
  notes?: string;
  extraOvertimeMinutes?: number;
}

interface TimerState {
  activeTimer: ActiveTimer | null;
  elapsedSeconds: number;
  completedPrompt: CompletedTimerPrompt | null;
  isSubmitting: boolean;
  error: string | null;
  lastLoggedSession: WorkSession | null;
  startTimer: (block: TimeBlock, nowMs?: number) => void;
  tick: (nowMs?: number) => void;
  stopTimerManually: (nowMs?: number) => void;
  hydrateFromStorage: (nowMs?: number) => void;
  submitCompletedSession: (
    options?: SubmitCompletedSessionOptions
  ) => Promise<WorkSession | null>;
  discardCompletedPrompt: () => void;
  reset: () => void;
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function persistTimer(timer: ActiveTimer): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Ignore storage quota or security errors
  }
}

function clearPersistedTimer(): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readPersistedTimer(): ActiveTimer | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ActiveTimer>;
    if (
      typeof parsed.timeBlockId !== 'string' ||
      typeof parsed.title !== 'string' ||
      typeof parsed.blockStartDateTime !== 'string' ||
      typeof parsed.blockEndDateTime !== 'string' ||
      typeof parsed.startedAt !== 'string'
    ) {
      clearPersistedTimer();
      return null;
    }
    return {
      timeBlockId: parsed.timeBlockId,
      title: parsed.title,
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : null,
      blockStartDateTime: parsed.blockStartDateTime,
      blockEndDateTime: parsed.blockEndDateTime,
      startedAt: parsed.startedAt,
    };
  } catch {
    clearPersistedTimer();
    return null;
  }
}

export const useTimerStore = create<TimerState>((set, get) => ({
  activeTimer: null,
  elapsedSeconds: 0,
  completedPrompt: null,
  isSubmitting: false,
  error: null,
  lastLoggedSession: null,

  startTimer: (block, nowMs) => {
    const now = nowMs ?? Date.now();
    const endMs = Date.parse(block.endDateTime);
    if (Number.isNaN(endMs)) {
      set({ error: 'Invalid time block end time.' });
      return;
    }

    const current = get().activeTimer;
    if (current && current.timeBlockId === block.id) {
      get().tick(now);
      return;
    }

    // Never allow an unstopped timer after the block has already ended.
    if (now >= endMs) {
      clearPersistedTimer();
      set({
        activeTimer: null,
        elapsedSeconds: 0,
        completedPrompt: {
          timeBlockId: block.id,
          title: block.title,
          projectId: block.projectId,
          startedAt: block.endDateTime,
          endedAt: block.endDateTime,
          autoStopped: true,
        },
        error: null,
      });
      return;
    }

    const timer: ActiveTimer = {
      timeBlockId: block.id,
      title: block.title,
      projectId: block.projectId,
      blockStartDateTime: block.startDateTime,
      blockEndDateTime: block.endDateTime,
      startedAt: new Date(now).toISOString(),
    };
    persistTimer(timer);
    set({
      activeTimer: timer,
      elapsedSeconds: 0,
      completedPrompt: null,
      error: null,
    });
  },

  tick: (nowMs) => {
    const { activeTimer } = get();
    if (!activeTimer) {
      return;
    }

    const now = nowMs ?? Date.now();
    const endMs = Date.parse(activeTimer.blockEndDateTime);
    const startMs = Date.parse(activeTimer.startedAt);
    if (Number.isNaN(endMs) || Number.isNaN(startMs)) {
      clearPersistedTimer();
      set({ activeTimer: null, elapsedSeconds: 0 });
      return;
    }

    if (now >= endMs) {
      clearPersistedTimer();
      const elapsedSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
      set({
        activeTimer: null,
        elapsedSeconds,
        completedPrompt: {
          timeBlockId: activeTimer.timeBlockId,
          title: activeTimer.title,
          projectId: activeTimer.projectId,
          startedAt: activeTimer.startedAt,
          endedAt: activeTimer.blockEndDateTime,
          autoStopped: true,
        },
        error: null,
      });
      return;
    }

    set({
      elapsedSeconds: Math.max(0, Math.floor((now - startMs) / 1000)),
    });
  },

  stopTimerManually: (nowMs) => {
    const { activeTimer } = get();
    if (!activeTimer) {
      return;
    }

    const now = nowMs ?? Date.now();
    const startMs = Date.parse(activeTimer.startedAt);
    const endMs = Date.parse(activeTimer.blockEndDateTime);
    const clampedMs = Math.min(Math.max(now, startMs), endMs);
    const endedAt =
      clampedMs === endMs
        ? activeTimer.blockEndDateTime
        : new Date(clampedMs).toISOString();

    clearPersistedTimer();
    set({
      activeTimer: null,
      elapsedSeconds: Math.max(0, Math.floor((clampedMs - startMs) / 1000)),
      completedPrompt: {
        timeBlockId: activeTimer.timeBlockId,
        title: activeTimer.title,
        projectId: activeTimer.projectId,
        startedAt: activeTimer.startedAt,
        endedAt,
        autoStopped: false,
      },
      error: null,
    });
  },

  hydrateFromStorage: (nowMs) => {
    if (!get().activeTimer) {
      const stored = readPersistedTimer();
      if (stored) {
        set({ activeTimer: stored });
      }
    }
    if (get().activeTimer) {
      get().tick(nowMs);
    }
  },

  submitCompletedSession: async (options) => {
    const { completedPrompt } = get();
    if (!completedPrompt) {
      return null;
    }

    const startMs = Date.parse(completedPrompt.startedAt);
    const endMs = Date.parse(completedPrompt.endedAt);
    const hasBlockDuration = endMs > startMs;
    const extraOvertimeMinutes = options?.extraOvertimeMinutes ?? 0;
    const trimmedNotes = options?.notes?.trim() ? options.notes.trim() : null;

    if (!hasBlockDuration && extraOvertimeMinutes <= 0) {
      set({ error: 'Select overtime minutes to log extra time, or discard.' });
      return null;
    }

    set({ isSubmitting: true, error: null });
    try {
      let latestSession: WorkSession | null = null;

      if (hasBlockDuration) {
        latestSession = await workSessionsApi.logSession({
          startedAt: completedPrompt.startedAt,
          endedAt: completedPrompt.endedAt,
          projectId: completedPrompt.projectId,
          timeBlockId: completedPrompt.timeBlockId,
          notes: trimmedNotes,
        });
      }

      if (extraOvertimeMinutes > 0) {
        const overtimeStart = completedPrompt.endedAt;
        const overtimeEnd = new Date(endMs + extraOvertimeMinutes * 60_000).toISOString();
        latestSession = await workSessionsApi.logSession({
          startedAt: overtimeStart,
          endedAt: overtimeEnd,
          durationMinutes: extraOvertimeMinutes,
          projectId: completedPrompt.projectId,
          timeBlockId: null,
          notes: trimmedNotes ? `Overtime: ${trimmedNotes}` : 'Overtime session',
        });
      }

      set({
        completedPrompt: null,
        isSubmitting: false,
        error: null,
        lastLoggedSession: latestSession,
      });
      return latestSession;
    } catch (error) {
      set({
        isSubmitting: false,
        error:
          error instanceof Error
            ? error.message
            : 'Could not log the work session. Please try again.',
      });
      return null;
    }
  },

  discardCompletedPrompt: () => {
    set({ completedPrompt: null, error: null });
  },

  reset: () => {
    clearPersistedTimer();
    set({
      activeTimer: null,
      elapsedSeconds: 0,
      completedPrompt: null,
      isSubmitting: false,
      error: null,
      lastLoggedSession: null,
    });
  },
}));
