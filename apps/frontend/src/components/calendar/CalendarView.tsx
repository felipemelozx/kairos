'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { AppHeader } from '@/components/AppHeader';
import { Project } from '@/lib/projects-api';
import { TimeBlock } from '@/lib/time-blocks-api';
import { useAuthStore } from '@/stores/auth-store';
import { CalendarViewMode, useCalendarStore } from '@/stores/calendar-store';
import { useProjectsStore } from '@/stores/projects-store';
import { useTimerStore } from '@/stores/timer-store';
import { TimeBlockCard } from './TimeBlockCard';
import { TimeBlockModal } from './TimeBlockModal';

export interface CalendarViewProps {
  renderBlockBadge?: (block: TimeBlock) => React.ReactNode;
  renderBlockActions?: (block: TimeBlock) => React.ReactNode;
  renderModalChecklist?: (block: TimeBlock) => React.ReactNode;
  renderModalTimerAction?: (block: TimeBlock) => React.ReactNode;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VIEW_MODES: ReadonlyArray<{ value: CalendarViewMode; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

function computeVisibleRange(
  viewMode: CalendarViewMode,
  selectedDate: Date
): { from: string; to: string } {
  if (viewMode === 'today') {
    const dayStart = startOfDay(selectedDate);
    return {
      from: dayStart.toISOString(),
      to: addDays(dayStart, 1).toISOString(),
    };
  }
  if (viewMode === 'week') {
    const weekStart = startOfWeek(selectedDate, { weekStartsOn: 0 });
    return {
      from: weekStart.toISOString(),
      to: addDays(weekStart, 7).toISOString(),
    };
  }
  const monthGridStart = startOfWeek(startOfMonth(selectedDate), { weekStartsOn: 0 });
  const monthGridEnd = endOfWeek(endOfMonth(selectedDate), { weekStartsOn: 0 });
  return {
    from: monthGridStart.toISOString(),
    to: addDays(monthGridEnd, 1).toISOString(),
  };
}

function formatRangeHeading(viewMode: CalendarViewMode, selectedDate: Date): string {
  if (viewMode === 'today') {
    return format(selectedDate, 'EEEE, MMM d, yyyy');
  }
  if (viewMode === 'week') {
    const start = startOfWeek(selectedDate, { weekStartsOn: 0 });
    const end = endOfWeek(selectedDate, { weekStartsOn: 0 });
    return `${format(start, 'MMM d')} - ${format(end, 'MMM d, yyyy')}`;
  }
  return format(selectedDate, 'MMMM yyyy');
}

export function CalendarView({
  renderBlockBadge,
  renderBlockActions,
  renderModalChecklist,
  renderModalTimerAction,
}: CalendarViewProps = {}) {
  const userId = useAuthStore((s) => s.user?.id);
  const { projects, fetchProjects } = useProjectsStore();
  const activeTimer = useTimerStore((s) => s.activeTimer);
  const startTimer = useTimerStore((s) => s.startTimer);
  const {
    viewMode,
    selectedDate,
    blocks,
    series,
    isLoading,
    error,
    setViewMode,
    setSelectedDate,
    navigatePrevious,
    navigateNext,
    navigateToday,
    fetchRange,
    fetchSeries,
  } = useCalendarStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingBlock, setEditingBlock] = useState<TimeBlock | null>(null);
  const [createDefaultDate, setCreateDefaultDate] = useState<string>(selectedDate);

  const selectedDateObj = useMemo(() => parseISO(selectedDate), [selectedDate]);
  const visibleRange = useMemo(
    () => computeVisibleRange(viewMode, selectedDateObj),
    [viewMode, selectedDateObj]
  );

  useEffect(() => {
    void fetchProjects(userId);
    void fetchSeries();
  }, [fetchProjects, fetchSeries, userId]);

  useEffect(() => {
    void fetchRange(visibleRange.from, visibleRange.to);
  }, [fetchRange, visibleRange.from, visibleRange.to]);

  const projectsById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) {
      map.set(project.id, project);
    }
    return map;
  }, [projects]);

  const seriesById = useMemo(() => {
    const map = new Map(series.map((item) => [item.id, item]));
    return map;
  }, [series]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDateObj, { weekStartsOn: 0 });
    const end = endOfWeek(selectedDateObj, { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [selectedDateObj]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(selectedDateObj), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(selectedDateObj), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [selectedDateObj]);

  const blocksForDay = (day: Date): TimeBlock[] => {
    return blocks
      .filter((block) => {
        const parsed = parseISO(block.startDateTime);
        return !Number.isNaN(parsed.getTime()) && isSameDay(parsed, day);
      })
      .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
  };

  const openCreateModal = (dateStr?: string) => {
    setEditingBlock(null);
    setModalMode('create');
    setCreateDefaultDate(dateStr ?? selectedDate);
    setModalOpen(true);
  };

  const openEditModal = (block: TimeBlock) => {
    setEditingBlock(block);
    setModalMode('edit');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingBlock(null);
  };

  const activeSeries =
    editingBlock?.seriesId ? seriesById.get(editingBlock.seriesId) ?? null : null;

  const defaultRenderBlockActions = (block: TimeBlock) => {
    const isRunning = activeTimer?.timeBlockId === block.id;
    return (
      <button
        type="button"
        disabled={isRunning}
        onClick={(event) => {
          event.stopPropagation();
          startTimer(block);
        }}
        className={
          isRunning
            ? 'rounded-lg border-2 border-brand-dark bg-brand-green px-2.5 py-1 text-xs font-bold text-ink shadow-nb-sm cursor-default'
            : 'rounded-lg border-2 border-brand-dark bg-brand-peach px-2.5 py-1 text-xs font-bold text-ink shadow-nb-sm transition-transform hover:-translate-x-px hover:-translate-y-px hover:bg-[#ffcab0]'
        }
      >
        {isRunning ? 'Running' : 'Start'}
      </button>
    );
  };

  const defaultRenderModalTimerAction = (block: TimeBlock) => {
    const isRunning = activeTimer?.timeBlockId === block.id;
    return (
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Execution Timer
          </p>
          <p className="text-sm font-medium text-ink">
            {isRunning
              ? 'Timer is currently running for this block.'
              : 'Track real execution time for this block.'}
          </p>
        </div>
        <button
          type="button"
          disabled={isRunning}
          onClick={() => startTimer(block)}
          className={
            isRunning
              ? 'inline-flex min-h-[40px] items-center justify-center rounded-xl border-2 border-brand-dark bg-brand-green px-4 py-1.5 text-sm font-bold text-ink shadow-nb-sm cursor-default'
              : 'btn-nb-primary min-h-[40px] px-4 py-1.5 text-sm'
          }
        >
          {isRunning ? 'Running' : 'Start'}
        </button>
      </div>
    );
  };

  const resolvedBlockActions = renderBlockActions ?? defaultRenderBlockActions;
  const resolvedModalTimerAction = renderModalTimerAction ?? defaultRenderModalTimerAction;

  return (
    <div className="min-h-screen bg-brand-light text-ink">
      <AppHeader />

      <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-headline text-ink">Calendar</h1>
            <p className="mt-1 font-mono text-sm tabular-nums text-ink-secondary">
              {formatRangeHeading(viewMode, selectedDateObj)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-xl border-2 border-brand-dark bg-white p-1 shadow-nb-sm"
            >
              {VIEW_MODES.map((option) => {
                const active = viewMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewMode(option.value)}
                    className={
                      active
                        ? 'rounded-lg border-2 border-brand-dark bg-brand-violet px-3 py-1.5 text-sm font-bold text-ink'
                        : 'rounded-lg border-2 border-transparent px-3 py-1.5 text-sm font-medium text-ink-secondary hover:text-ink'
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div role="group" aria-label="Date navigation" className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={navigatePrevious}
                className="btn-nb-secondary min-h-[42px] px-3 py-1.5 text-sm"
              >
                Previous
              </button>
              <button
                type="button"
                aria-label="Jump to today"
                onClick={navigateToday}
                className="btn-nb-secondary min-h-[42px] px-3 py-1.5 text-sm"
              >
                Today
              </button>
              <button
                type="button"
                onClick={navigateNext}
                className="btn-nb-secondary min-h-[42px] px-3 py-1.5 text-sm"
              >
                Next
              </button>
            </div>

            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="btn-nb-primary min-h-[42px] px-4 py-2 text-sm"
            >
              New Time Block
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="nb-card p-8 text-center">
            <p role="status" className="text-body text-ink-secondary">
              Loading calendar...
            </p>
          </div>
        ) : error ? (
          <div role="alert" className="nb-card border-danger bg-danger-subtle p-6 text-danger">
            <p className="font-medium">{error}</p>
            <button
              type="button"
              onClick={() => void fetchRange(visibleRange.from, visibleRange.to)}
              className="btn-nb-secondary mt-3 min-h-[40px] px-4 py-1.5 text-sm"
            >
              Retry
            </button>
          </div>
        ) : viewMode === 'today' ? (
          <section aria-label="Today schedule" className="nb-card p-6">
            {(() => {
              const dayBlocks = blocksForDay(selectedDateObj);
              if (dayBlocks.length === 0) {
                return (
                  <div className="py-8 text-center">
                    <h2 className="font-display text-title text-ink">
                      No time blocks for this day
                    </h2>
                    <p className="mt-2 text-sm text-ink-secondary">
                      Plan a focused time block to organize your day.
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateModal(selectedDate)}
                      className="btn-nb-primary mt-4 min-h-[42px] px-4 py-2 text-sm"
                    >
                      Schedule Time Block
                    </button>
                  </div>
                );
              }
              return (
                <ul className="space-y-3">
                  {dayBlocks.map((block) => (
                    <li key={block.id}>
                      <TimeBlockCard
                        block={block}
                        project={block.projectId ? projectsById.get(block.projectId) ?? null : null}
                        onClick={openEditModal}
                        badgeSlot={renderBlockBadge?.(block)}
                        actionsSlot={resolvedBlockActions(block)}
                      />
                    </li>
                  ))}
                </ul>
              );
            })()}
          </section>
        ) : viewMode === 'week' ? (
          <section aria-label="Week schedule" className="grid grid-cols-1 gap-3 md:grid-cols-7">
            {weekDays.map((day) => {
              const dayKey = format(day, 'yyyy-MM-dd');
              const dayBlocks = blocksForDay(day);
              const todayFlag = isToday(day);
              const selectedFlag = isSameDay(day, selectedDateObj);
              return (
                <div
                  key={dayKey}
                  data-testid={`week-day-${dayKey}`}
                  className={`flex min-h-[260px] flex-col rounded-2xl border-2 border-brand-dark p-3 shadow-nb-sm ${
                    todayFlag ? 'bg-brand-peach/35' : 'bg-white'
                  } ${selectedFlag ? 'ring-2 ring-brand-violet' : ''}`}
                >
                  <div className="mb-3 flex items-center justify-between border-b-2 border-brand-dark pb-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDate(dayKey)}
                      className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet rounded"
                    >
                      <span className="block font-mono text-xs font-semibold uppercase text-ink-secondary">
                        {format(day, 'EEE')}
                      </span>
                      <span className="font-display text-lg font-bold text-ink">
                        {format(day, 'd')}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Add time block on ${format(day, 'MMM d')}`}
                      onClick={() => openCreateModal(dayKey)}
                      className="rounded-lg border-2 border-brand-dark bg-brand-light px-2 py-0.5 text-xs font-bold text-ink hover:bg-brand-peach"
                    >
                      +
                    </button>
                  </div>

                  {dayBlocks.length === 0 ? (
                    <p className="mt-2 text-xs text-ink-secondary">No blocks</p>
                  ) : (
                    <ul className="space-y-2">
                      {dayBlocks.map((block) => (
                        <li key={block.id}>
                          <TimeBlockCard
                            block={block}
                            project={
                              block.projectId ? projectsById.get(block.projectId) ?? null : null
                            }
                            onClick={openEditModal}
                            badgeSlot={renderBlockBadge?.(block)}
                            actionsSlot={resolvedBlockActions(block)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        ) : (
          <section aria-label="Month schedule" className="nb-card overflow-hidden p-4">
            <div className="mb-2 grid grid-cols-7 gap-2">
              {WEEKDAY_HEADERS.map((weekday) => (
                <div
                  key={weekday}
                  className="py-1 text-center font-mono text-xs font-bold uppercase text-ink-secondary"
                >
                  {weekday}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-2">
              {monthDays.map((day) => {
                const dayKey = format(day, 'yyyy-MM-dd');
                const dayBlocks = blocksForDay(day);
                const inMonth = isSameMonth(day, selectedDateObj);
                const todayFlag = isToday(day);
                const visibleBlocks = dayBlocks.slice(0, 3);
                const overflowCount = dayBlocks.length - visibleBlocks.length;
                return (
                  <div
                    key={dayKey}
                    data-testid={`month-day-${dayKey}`}
                    className={`min-h-[120px] rounded-xl border-2 border-brand-dark p-2 ${
                      todayFlag
                        ? 'bg-brand-peach/35'
                        : inMonth
                          ? 'bg-white'
                          : 'bg-surface-muted/70 text-ink-secondary'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(dayKey);
                          setViewMode('today');
                        }}
                        className="font-mono text-xs font-bold text-ink hover:underline"
                      >
                        {format(day, 'd')}
                      </button>
                      <button
                        type="button"
                        aria-label={`Add time block on ${format(day, 'MMM d')}`}
                        onClick={() => openCreateModal(dayKey)}
                        className="rounded border border-brand-dark bg-brand-light px-1.5 text-[11px] font-bold text-ink hover:bg-brand-peach"
                      >
                        +
                      </button>
                    </div>
                    <div className="space-y-1">
                      {visibleBlocks.map((block) => (
                        <TimeBlockCard
                          key={block.id}
                          block={block}
                          project={
                            block.projectId ? projectsById.get(block.projectId) ?? null : null
                          }
                          onClick={openEditModal}
                          compact
                        />
                      ))}
                      {overflowCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(dayKey);
                            setViewMode('today');
                          }}
                          className="w-full rounded px-1 py-0.5 text-left font-mono text-[11px] font-semibold text-ink-secondary hover:bg-brand-light hover:text-ink"
                        >
                          +{overflowCount} more
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <TimeBlockModal
        isOpen={modalOpen}
        mode={modalMode}
        block={editingBlock}
        seriesItem={activeSeries}
        projects={projects}
        defaultDate={createDefaultDate}
        onClose={closeModal}
        checklistSlot={
          editingBlock && renderModalChecklist ? renderModalChecklist(editingBlock) : undefined
        }
        timerActionSlot={
          editingBlock ? resolvedModalTimerAction(editingBlock) : undefined
        }
      />
    </div>
  );
}
