'use client';

import { useEffect } from 'react';
import { format, parseISO } from 'date-fns';
import { useTimerStore } from '@/stores/timer-store';

function formatTimerClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function formatEndTime(iso: string): string {
  const parsed = parseISO(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '--:--';
  }
  return format(parsed, 'HH:mm');
}

export function GlobalTimerBar() {
  const activeTimer = useTimerStore((s) => s.activeTimer);
  const elapsedSeconds = useTimerStore((s) => s.elapsedSeconds);
  const hydrateFromStorage = useTimerStore((s) => s.hydrateFromStorage);
  const tick = useTimerStore((s) => s.tick);
  const stopTimerManually = useTimerStore((s) => s.stopTimerManually);

  useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  useEffect(() => {
    if (!activeTimer) {
      return;
    }
    const intervalId = window.setInterval(() => {
      tick();
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [activeTimer, tick]);

  if (!activeTimer) {
    return null;
  }

  const startedMs = Date.parse(activeTimer.startedAt);
  const endMs = Date.parse(activeTimer.blockEndDateTime);
  const totalSeconds =
    !Number.isNaN(startedMs) && !Number.isNaN(endMs)
      ? Math.max(1, Math.floor((endMs - startedMs) / 1000))
      : 1;
  const clampedElapsed = Math.min(totalSeconds, Math.max(0, elapsedSeconds));
  const remainingSeconds = Math.max(0, totalSeconds - clampedElapsed);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((clampedElapsed / totalSeconds) * 100))
  );

  return (
    <div
      role="region"
      aria-label="Active timer"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[960px] -translate-x-1/2 rounded-2xl border-2 border-brand-dark bg-brand-peach px-5 py-3.5 shadow-nb-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="status-badge live px-2.5 py-0.5 text-[11px]">Running</span>
            <p className="truncate font-display text-sm font-bold text-ink sm:text-base">
              {activeTimer.title}
            </p>
          </div>

          <div className="mt-2 flex items-center gap-3">
            <div
              role="progressbar"
              aria-label="Time block progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-brand-dark bg-white"
            >
              <div
                className="h-full bg-brand-green transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-ink-secondary">
              Ends {formatEndTime(activeTimer.blockEndDateTime)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p
              data-testid="timer-elapsed"
              className="font-mono text-xl font-bold tabular-nums text-ink sm:text-2xl"
            >
              {formatTimerClock(elapsedSeconds)}
            </p>
            <p className="font-mono text-[11px] font-medium tabular-nums text-ink-secondary">
              Remaining {formatTimerClock(remainingSeconds)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => stopTimerManually()}
            className="btn-nb-secondary min-h-[44px] px-4 py-2 text-sm"
          >
            Stop &amp; Log
          </button>
        </div>
      </div>
    </div>
  );
}
