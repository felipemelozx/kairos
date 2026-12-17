'use client';

import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CompletedTimerPrompt, useTimerStore } from '@/stores/timer-store';

const OVERTIME_PRESETS = [15, 30, 45] as const;
const MAX_NOTES_LENGTH = 1000;
const MAX_OVERTIME_MINUTES = 480;

function formatDurationSummary(startedAt: string, endedAt: string): string {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return '0 min';
  }
  const totalSeconds = Math.floor((endMs - startMs) / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 1) {
    return `${totalSeconds}s`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (hours > 0) {
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
  }
  return `${totalMinutes} min`;
}

function formatClockTime(iso: string): string {
  const parsed = parseISO(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '--:--';
  }
  return format(parsed, 'HH:mm');
}

export function TimerCompletionDialog() {
  const completedPrompt = useTimerStore((s) => s.completedPrompt);

  if (!completedPrompt) {
    return null;
  }

  const promptKey = `${completedPrompt.timeBlockId}-${completedPrompt.startedAt}-${completedPrompt.endedAt}`;
  return <TimerCompletionDialogContent key={promptKey} completedPrompt={completedPrompt} />;
}

function TimerCompletionDialogContent({
  completedPrompt,
}: {
  completedPrompt: CompletedTimerPrompt;
}) {
  const isSubmitting = useTimerStore((s) => s.isSubmitting);
  const error = useTimerStore((s) => s.error);
  const submitCompletedSession = useTimerStore((s) => s.submitCompletedSession);
  const discardCompletedPrompt = useTimerStore((s) => s.discardCompletedPrompt);

  const [notes, setNotes] = useState('');
  const [overtimeInput, setOvertimeInput] = useState('');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault();
        discardCompletedPrompt();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [discardCompletedPrompt, isSubmitting]);

  const startMs = Date.parse(completedPrompt.startedAt);
  const endMs = Date.parse(completedPrompt.endedAt);
  const hasBlockDuration = !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs;

  const parsedOvertime = Number.parseInt(overtimeInput, 10);
  const extraOvertimeMinutes =
    Number.isFinite(parsedOvertime) && parsedOvertime > 0
      ? Math.min(MAX_OVERTIME_MINUTES, parsedOvertime)
      : 0;

  const handleTogglePreset = (minutes: number) => {
    setOvertimeInput((current) =>
      Number.parseInt(current, 10) === minutes ? '' : String(minutes)
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submitCompletedSession({
      notes,
      extraOvertimeMinutes,
    });
  };

  const statusText = completedPrompt.autoStopped
    ? hasBlockDuration
      ? 'Auto-stopped at block end'
      : 'Block already ended'
    : 'Timer stopped';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close session completion dialog"
        onClick={() => {
          if (!isSubmitting) {
            discardCompletedPrompt();
          }
        }}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-ink/40"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="timer-completion-title"
        className="relative nb-card max-h-[90vh] w-full max-w-lg overflow-y-auto overscroll-contain p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="status-badge new px-2.5 py-0.5 text-[11px]">{statusText}</span>
            <h2 id="timer-completion-title" className="mt-2 font-display text-title text-ink">
              Log Work Session
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-ink-secondary">
              {completedPrompt.title}
            </p>
          </div>
          <button
            type="button"
            onClick={discardCompletedPrompt}
            disabled={isSubmitting}
            aria-label="Close"
            className="btn-nb-secondary min-h-[36px] px-3 py-1 text-xs"
          >
            Close
          </button>
        </div>

        <div className="mt-4 rounded-xl border-2 border-brand-dark bg-brand-light p-3.5">
          {hasBlockDuration ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Executed Block Time
                </p>
                <p className="mt-0.5 font-mono text-sm tabular-nums text-ink">
                  {formatClockTime(completedPrompt.startedAt)} -{' '}
                  {formatClockTime(completedPrompt.endedAt)}
                </p>
              </div>
              <p className="font-mono text-lg font-bold tabular-nums text-ink">
                {formatDurationSummary(completedPrompt.startedAt, completedPrompt.endedAt)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-secondary">
              This time block has already ended. Add extra project time below to log an orphan
              overtime session.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate aria-busy={isSubmitting}>
          <div>
            <label
              htmlFor="timer-session-notes"
              className="mb-1 block text-sm font-medium text-ink-secondary"
            >
              Session notes (optional)
            </label>
            <textarea
              id="timer-session-notes"
              name="notes"
              rows={3}
              maxLength={MAX_NOTES_LENGTH}
              placeholder="Summarize what you executed..."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="input-nb resize-y text-sm"
            />
          </div>

          <div className="rounded-xl border-2 border-brand-dark bg-brand-peach/35 p-4">
            <p className="text-sm font-bold text-ink">Extra project time (orphan log)</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Worked past the block? Log extra minutes directly to the project without linking to
              the closed block.
            </p>

            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Overtime presets">
              {OVERTIME_PRESETS.map((minutes) => {
                const selected = extraOvertimeMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleTogglePreset(minutes)}
                    className={
                      selected
                        ? 'rounded-xl border-2 border-brand-dark bg-brand-violet px-3.5 py-2 font-mono text-xs font-bold text-ink shadow-nb-sm'
                        : 'rounded-xl border-2 border-brand-dark bg-white px-3.5 py-2 font-mono text-xs font-bold text-ink shadow-nb-sm hover:bg-brand-light'
                    }
                  >
                    +{minutes}m
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label
                htmlFor="timer-custom-overtime"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                Custom overtime (minutes)
              </label>
              <input
                id="timer-custom-overtime"
                name="extraOvertimeMinutes"
                type="number"
                min={0}
                max={MAX_OVERTIME_MINUTES}
                placeholder="0"
                value={overtimeInput}
                onChange={(event) => setOvertimeInput(event.target.value)}
                className="input-nb font-mono text-sm"
              />
            </div>

            {extraOvertimeMinutes > 0 ? (
              <p className="mt-2 font-mono text-xs font-bold text-ink">
                Orphan log queued: +{extraOvertimeMinutes} min extra project time
              </p>
            ) : null}
          </div>

          {error ? (
            <p role="alert" aria-live="polite" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={discardCompletedPrompt}
              disabled={isSubmitting}
              className="btn-nb-secondary min-h-[44px] px-4 py-2 text-sm"
            >
              Discard
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-nb-primary min-h-[44px] px-4 py-2 text-sm"
            >
              {isSubmitting ? 'Saving...' : 'Save Work Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
