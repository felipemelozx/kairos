'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { DailyReviewMetric, ProjectReviewMetric } from '@/lib/review-api';
import { useAuthStore } from '@/stores/auth-store';
import { ReviewRangePreset, useReviewStore } from '@/stores/review-store';

interface PresetOption {
  key: ReviewRangePreset;
  label: string;
}

const PRESET_OPTIONS: PresetOption[] = [
  { key: 'today', label: 'Today' },
  { key: 'this_week', label: 'This Week' },
  { key: 'last_7_days', label: 'Last 7 Days' },
  { key: 'this_month', label: 'This Month' },
];

const NAV_LINKS = [
  { href: '/calendar', label: 'Calendar' },
  { href: '/kanban', label: 'Kanban' },
  { href: '/review', label: 'Review' },
  { href: '/projects', label: 'Projects' },
] as const;

function formatDuration(minutes: number): string {
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

function formatHours(hours: number): string {
  return `${hours.toFixed(2)}h`;
}

function formatSignedHours(hours: number): string {
  if (hours > 0) {
    return `+${hours.toFixed(2)}h`;
  }
  if (hours < 0) {
    return `-${Math.abs(hours).toFixed(2)}h`;
  }
  return '0.00h';
}

function formatSignedMinutes(minutes: number): string {
  if (minutes > 0) {
    return `+${formatDuration(minutes)}`;
  }
  if (minutes < 0) {
    return `-${formatDuration(minutes)}`;
  }
  return formatDuration(0);
}

function getDeltaTone(deltaMinutes: number): {
  label: string;
  badgeClass: string;
} {
  if (deltaMinutes > 0) {
    return { label: 'Ahead', badgeClass: 'bg-brand-green text-ink' };
  }
  if (deltaMinutes < 0) {
    return { label: 'Behind', badgeClass: 'bg-brand-peach text-ink' };
  }
  return { label: 'On Target', badgeClass: 'bg-white text-ink' };
}

function toPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((value / max) * 100));
}

function DailyBarRow({
  day,
  maxMinutes,
}: {
  day: DailyReviewMetric;
  maxMinutes: number;
}) {
  const plannedPct = toPercent(day.plannedMinutes, maxMinutes);
  const executedPct = toPercent(day.executedMinutes, maxMinutes);

  return (
    <li className="rounded-xl border-2 border-brand-dark bg-brand-light p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold tabular-nums text-ink">
            {day.date}
          </span>
          {day.activeDay ? (
            <span className="rounded-md border-2 border-brand-dark bg-brand-green px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-ink">
              Active
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-ink-secondary">
          <span>Planned {formatDuration(day.plannedMinutes)}</span>
          <span>Executed {formatDuration(day.executedMinutes)}</span>
          <span className="font-bold text-ink">
            Delta {formatSignedMinutes(day.deltaMinutes)}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-xs font-semibold text-ink-secondary">
            Planned
          </span>
          <div
            className="h-4 flex-1 overflow-hidden rounded-md border-2 border-brand-dark bg-white"
            role="img"
            aria-label={`Planned on ${day.date}: ${formatDuration(day.plannedMinutes)}`}
          >
            <div
              className="h-full bg-brand-violet transition-all duration-200"
              style={{ width: `${plannedPct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-xs font-semibold text-ink-secondary">
            Executed
          </span>
          <div
            className="h-4 flex-1 overflow-hidden rounded-md border-2 border-brand-dark bg-white"
            role="img"
            aria-label={`Executed on ${day.date}: ${formatDuration(day.executedMinutes)}`}
          >
            <div
              className="h-full bg-brand-green transition-all duration-200"
              style={{ width: `${executedPct}%` }}
            />
          </div>
        </div>
      </div>
    </li>
  );
}

function ProjectBreakdownRow({
  project,
  maxMinutes,
}: {
  project: ProjectReviewMetric;
  maxMinutes: number;
}) {
  const plannedPct = toPercent(project.plannedMinutes, maxMinutes);
  const executedPct = toPercent(project.executedMinutes, maxMinutes);
  const deltaTone = getDeltaTone(project.deltaMinutes);

  return (
    <tr className="border-t-2 border-brand-dark align-middle">
      <th scope="row" className="py-4 pr-4 text-left font-medium text-ink">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-block h-4 w-4 shrink-0 rounded-sm border-2 border-brand-dark"
            style={{ backgroundColor: project.projectColor }}
          />
          <span className="font-semibold text-ink">{project.projectName}</span>
        </div>
      </th>
      <td className="py-4 pr-4 font-mono text-sm tabular-nums text-ink">
        <div>{formatHours(project.plannedHours)}</div>
        <div className="text-xs text-ink-secondary">
          {formatDuration(project.plannedMinutes)}
        </div>
      </td>
      <td className="py-4 pr-4 font-mono text-sm tabular-nums text-ink">
        <div>{formatHours(project.executedHours)}</div>
        <div className="text-xs text-ink-secondary">
          {formatDuration(project.executedMinutes)}
        </div>
      </td>
      <td className="min-w-[180px] py-4 pr-4">
        <div className="space-y-1.5">
          <div
            className="h-3 w-full overflow-hidden rounded-sm border-2 border-brand-dark bg-brand-light"
            role="img"
            aria-label={`${project.projectName} planned ${formatHours(project.plannedHours)}`}
          >
            <div
              className="h-full bg-brand-violet"
              style={{ width: `${plannedPct}%` }}
            />
          </div>
          <div
            className="h-3 w-full overflow-hidden rounded-sm border-2 border-brand-dark bg-brand-light"
            role="img"
            aria-label={`${project.projectName} executed ${formatHours(project.executedHours)}`}
          >
            <div
              className="h-full bg-brand-green"
              style={{ width: `${executedPct}%` }}
            />
          </div>
        </div>
      </td>
      <td className="py-4 text-right">
        <span
          className={`inline-flex items-center rounded-md border-2 border-brand-dark px-2.5 py-1 font-mono text-xs font-bold tabular-nums shadow-nb-sm ${deltaTone.badgeClass}`}
        >
          {formatSignedHours(project.deltaHours)}
        </span>
      </td>
    </tr>
  );
}

export function ReviewDashboard() {
  const {
    preset,
    startDate,
    endDate,
    metrics,
    isLoading,
    error,
    setPreset,
    fetchMetrics,
  } = useReviewStore();

  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    void fetchMetrics(userId);
  }, [fetchMetrics, userId, startDate, endDate]);

  const isEmpty =
    Boolean(metrics) &&
    metrics!.totalPlannedMinutes === 0 &&
    metrics!.totalExecutedMinutes === 0 &&
    metrics!.projectBreakdown.length === 0;

  const maxDailyMinutes = metrics
    ? Math.max(
        1,
        ...metrics.dailyBreakdown.flatMap((d) => [d.plannedMinutes, d.executedMinutes])
      )
    : 1;

  const maxProjectMinutes = metrics
    ? Math.max(
        1,
        ...metrics.projectBreakdown.flatMap((p) => [p.plannedMinutes, p.executedMinutes])
      )
    : 1;

  const totalDeltaTone = metrics ? getDeltaTone(metrics.totalDeltaMinutes) : null;

  return (
    <div className="min-h-screen bg-brand-light text-ink">
      <div className="px-4 pt-4 sm:px-6">
        <header className="mx-auto w-full max-w-[1200px] rounded-2xl border-2 border-brand-dark bg-white shadow-nb-md">
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
            <Link
              href="/"
              className="font-display text-title font-bold uppercase tracking-tight text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet"
            >
              Kairos
            </Link>
            <nav aria-label="Primary" className="flex flex-wrap items-center gap-2">
              {NAV_LINKS.map((item) => {
                const isActive = item.href === '/review';
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={
                      isActive
                        ? 'inline-flex min-h-[40px] items-center rounded-xl border-2 border-brand-dark bg-brand-peach px-4 py-1.5 text-sm font-bold text-ink shadow-nb-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                        : 'inline-flex min-h-[40px] items-center rounded-xl border-2 border-transparent px-4 py-1.5 text-sm font-semibold text-ink-secondary transition-colors hover:border-brand-dark hover:bg-brand-light hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </header>
      </div>

      <main id="review-content" className="mx-auto w-full max-w-[1200px] px-6 py-10 md:px-8">
        <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-headline text-ink">Review</h1>
            <p className="mt-2 text-body text-ink-secondary">
              Reconcile planned time blocks against executed work sessions.
            </p>
            <p className="mt-2 font-mono text-xs uppercase tracking-wider text-ink-secondary tabular-nums">
              UTC Range: {startDate} to {endDate}
            </p>
          </div>

          <div
            role="group"
            aria-label="Date range presets"
            className="flex flex-wrap items-center gap-2"
          >
            {PRESET_OPTIONS.map((option) => {
              const pressed = preset === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setPreset(option.key)}
                  className={
                    pressed
                      ? 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-brand-peach px-4 py-2 text-sm font-bold text-ink shadow-nb-sm transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                      : 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="nb-card p-8 text-center">
            <p role="status" className="text-body font-medium text-ink-secondary">
              Loading review metrics...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="nb-card border-danger bg-danger-subtle p-6 text-danger"
          >
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => void fetchMetrics(userId)}
              className="btn-nb-secondary mt-4 min-h-[44px]"
            >
              Retry
            </button>
          </div>
        ) : metrics ? (
          <div className="space-y-8">
            <section aria-label="Summary metrics" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <article className="nb-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-label uppercase text-ink-secondary">
                    Planned Hours
                  </h2>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-sm border-2 border-brand-dark bg-brand-violet"
                  />
                </div>
                <p className="mt-3 font-display text-3xl font-bold tabular-nums text-ink">
                  {formatHours(metrics.totalPlannedHours)}
                </p>
                <p className="mt-1 font-mono text-data tabular-nums text-ink-secondary">
                  {formatDuration(metrics.totalPlannedMinutes)}
                </p>
              </article>

              <article className="nb-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-label uppercase text-ink-secondary">
                    Executed Hours
                  </h2>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-sm border-2 border-brand-dark bg-brand-green"
                  />
                </div>
                <p className="mt-3 font-display text-3xl font-bold tabular-nums text-ink">
                  {formatHours(metrics.totalExecutedHours)}
                </p>
                <p className="mt-1 font-mono text-data tabular-nums text-ink-secondary">
                  {formatDuration(metrics.totalExecutedMinutes)}
                </p>
              </article>

              <article className="nb-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-label uppercase text-ink-secondary">
                    Planned vs Executed Delta
                  </h2>
                  {totalDeltaTone ? (
                    <span
                      className={`rounded-md border-2 border-brand-dark px-2 py-0.5 text-xs font-bold uppercase ${totalDeltaTone.badgeClass}`}
                    >
                      {totalDeltaTone.label}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 font-display text-3xl font-bold tabular-nums text-ink">
                  {formatSignedHours(metrics.totalDeltaHours)}
                </p>
                <p className="mt-1 font-mono text-data tabular-nums text-ink-secondary">
                  {formatSignedMinutes(metrics.totalDeltaMinutes)}
                </p>
              </article>

              <article className="nb-card-peach p-6">
                <h2 className="font-mono text-label uppercase text-ink">
                  Active Consistency Streak
                </h2>
                <p className="mt-3 font-display text-3xl font-bold tabular-nums text-ink">
                  {metrics.currentStreakDays}{' '}
                  {metrics.currentStreakDays === 1 ? 'day' : 'days'}
                </p>
                <p className="mt-1 font-mono text-data tabular-nums text-ink">
                  {metrics.activeDays} active {metrics.activeDays === 1 ? 'day' : 'days'} · Longest:{' '}
                  {metrics.longestStreakDays}d
                </p>
              </article>
            </section>

            {isEmpty ? (
              <section className="nb-card p-8 text-center">
                <h2 className="font-display text-title text-ink">
                  No activity in this range
                </h2>
                <p className="mt-2 text-body text-ink-secondary">
                  No time blocks or work sessions were recorded between {metrics.startDate} and{' '}
                  {metrics.endDate}.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link href="/calendar" className="btn-nb-primary min-h-[44px]">
                    Plan in Calendar
                  </Link>
                  <Link href="/projects" className="btn-nb-secondary min-h-[44px]">
                    Manage Projects
                  </Link>
                </div>
              </section>
            ) : (
              <>
                <section aria-labelledby="daily-chart-heading" className="nb-card p-6">
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 id="daily-chart-heading" className="font-display text-title text-ink">
                        Daily Planned vs Executed
                      </h2>
                      <p className="mt-1 text-sm text-ink-secondary">
                        Comparative daily commitment and actual executed focus time.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-wide text-ink">
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-sm border-2 border-brand-dark bg-brand-violet"
                        />
                        Planned
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-sm border-2 border-brand-dark bg-brand-green"
                        />
                        Executed
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-3">
                    {metrics.dailyBreakdown.map((day) => (
                      <DailyBarRow key={day.date} day={day} maxMinutes={maxDailyMinutes} />
                    ))}
                  </ul>
                </section>

                <section aria-labelledby="project-breakdown-heading" className="nb-card p-6">
                  <h2 id="project-breakdown-heading" className="font-display text-title text-ink">
                    Project Breakdown
                  </h2>
                  <p className="mt-1 text-sm text-ink-secondary">
                    Planned vs executed distribution grouped by project.
                  </p>

                  {metrics.projectBreakdown.length === 0 ? (
                    <p className="mt-4 text-sm text-ink-secondary">
                      No project activity recorded for this range.
                    </p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full border-collapse">
                        <caption className="sr-only">
                          Planned versus executed hours broken down by project
                        </caption>
                        <thead>
                          <tr className="text-left font-mono text-label uppercase text-ink-secondary">
                            <th scope="col" className="pb-3 pr-4">
                              Project
                            </th>
                            <th scope="col" className="pb-3 pr-4">
                              Planned
                            </th>
                            <th scope="col" className="pb-3 pr-4">
                              Executed
                            </th>
                            <th scope="col" className="pb-3 pr-4">
                              Comparison
                            </th>
                            <th scope="col" className="pb-3 text-right">
                              Delta
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.projectBreakdown.map((project) => (
                            <ProjectBreakdownRow
                              key={project.projectId ?? 'unassigned'}
                              project={project}
                              maxMinutes={maxProjectMinutes}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
