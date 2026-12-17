'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Project } from '@/lib/projects-api';
import {
  SeriesPattern,
  SeriesPatternType,
  TimeBlock,
  TimeBlockSeries,
  timeBlockSeriesApi,
} from '@/lib/time-blocks-api';
import { useCalendarStore } from '@/stores/calendar-store';
import { RecurrenceScope, RecurrenceScopeDialog } from './RecurrenceScopeDialog';

export type RecurrenceChoice = 'NONE' | 'DAILY' | 'DAILY_INTERVAL' | 'WEEKLY_WEEKDAYS';

export interface TimeBlockModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  block?: TimeBlock | null;
  seriesItem?: TimeBlockSeries | null;
  projects: Project[];
  defaultDate?: string;
  onClose: () => void;
  checklistSlot?: React.ReactNode;
  timerActionSlot?: React.ReactNode;
}

const WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

const MAX_TITLE_LENGTH = 200;

interface FormErrors {
  title?: string;
  start?: string;
  end?: string;
  interval?: string;
  weekdays?: string;
  seriesEnd?: string;
}

function toLocalDateTimeInput(iso: string): string {
  const parsed = parseISO(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return format(parsed, "yyyy-MM-dd'T'HH:mm");
}

function getTodayDateString(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

function mapSeriesPatternToChoice(pattern?: SeriesPattern | null): RecurrenceChoice {
  if (!pattern || pattern.type === 'SINGLE') {
    return 'NONE';
  }
  return pattern.type;
}

function buildInitialValues(
  mode: 'create' | 'edit',
  block: TimeBlock | null,
  seriesItem: TimeBlockSeries | null,
  defaultDate?: string
) {
  if (mode === 'edit' && block) {
    const startParsed = parseISO(block.startDateTime);
    return {
      title: block.title,
      projectId: block.projectId ?? '',
      startInput: toLocalDateTimeInput(block.startDateTime),
      endInput: toLocalDateTimeInput(block.endDateTime),
      recurrence: mapSeriesPatternToChoice(seriesItem?.pattern),
      interval: String(seriesItem?.pattern?.interval ?? 2),
      weekdays:
        seriesItem?.pattern?.weekdays && seriesItem.pattern.weekdays.length > 0
          ? seriesItem.pattern.weekdays
          : [Number.isNaN(startParsed.getTime()) ? 1 : startParsed.getDay()],
      seriesEndDate: seriesItem?.endDate ?? '',
    };
  }
  const baseDate = defaultDate || getTodayDateString();
  const parsedBase = parseISO(baseDate);
  return {
    title: '',
    projectId: '',
    startInput: `${baseDate}T09:00`,
    endInput: `${baseDate}T10:00`,
    recurrence: 'NONE' as RecurrenceChoice,
    interval: '2',
    weekdays: [Number.isNaN(parsedBase.getTime()) ? 1 : parsedBase.getDay()],
    seriesEndDate: '',
  };
}

export function TimeBlockModal(props: TimeBlockModalProps) {
  if (!props.isOpen) {
    return null;
  }
  const formKey = `${props.mode}-${props.block?.id ?? 'new'}-${props.seriesItem?.id ?? 'none'}-${props.defaultDate ?? 'today'}`;
  return <TimeBlockModalContent key={formKey} {...props} />;
}

function TimeBlockModalContent({
  mode,
  block = null,
  seriesItem = null,
  projects,
  defaultDate,
  onClose,
  checklistSlot,
  timerActionSlot,
}: TimeBlockModalProps) {
  const {
    isSubmitting,
    createSingleBlock,
    createRecurringSeries,
    updateOccurrenceOnly,
    deleteOccurrenceOnly,
    updateThisAndFuture,
    deleteThisAndFuture,
  } = useCalendarStore();

  const initial = buildInitialValues(mode, block, seriesItem, defaultDate);
  const [title, setTitle] = useState(initial.title);
  const [projectId, setProjectId] = useState(initial.projectId);
  const [startInput, setStartInput] = useState(initial.startInput);
  const [endInput, setEndInput] = useState(initial.endInput);
  const [recurrence, setRecurrence] = useState<RecurrenceChoice>(initial.recurrence);
  const [interval, setInterval] = useState(initial.interval);
  const [weekdays, setWeekdays] = useState<number[]>(initial.weekdays);
  const [seriesEndDate, setSeriesEndDate] = useState(initial.seriesEndDate);
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState('');
  const [scopeAction, setScopeAction] = useState<'edit' | 'delete' | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<HTMLInputElement>(null);
  const seriesEndRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting && !scopeAction) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, scopeAction, onClose]);

  const selectableProjects = useMemo(() => {
    return projects.filter(
      (project) => project.status === 'ACTIVE' || project.id === block?.projectId
    );
  }, [projects, block?.projectId]);

  const clearError = (field: keyof FormErrors) => {
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    if (formError) {
      setFormError('');
    }
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort((a, b) => a - b)
    );
    clearError('weekdays');
  };

  const validate = (): FormErrors => {
    const errors: FormErrors = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      errors.title = 'Title is required.';
    } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      errors.title = `Title must be at most ${MAX_TITLE_LENGTH} characters.`;
    }

    const startDateObj = new Date(startInput);
    const endDateObj = new Date(endInput);
    if (!startInput || Number.isNaN(startDateObj.getTime())) {
      errors.start = 'Start date and time is required.';
    }
    if (!endInput || Number.isNaN(endDateObj.getTime())) {
      errors.end = 'End date and time is required.';
    } else if (
      !errors.start &&
      endDateObj.getTime() <= startDateObj.getTime()
    ) {
      errors.end = 'End date and time must be after start date and time.';
    }

    const isRecurring = recurrence !== 'NONE';
    if (isRecurring && !errors.start && !errors.end) {
      const durationMinutes = Math.round(
        (endDateObj.getTime() - startDateObj.getTime()) / 60000
      );
      if (durationMinutes < 1 || durationMinutes > 1440) {
        errors.end = 'Recurring time blocks must be between 1 minute and 24 hours.';
      }
    }

    if (recurrence === 'DAILY_INTERVAL') {
      const parsedInterval = Number.parseInt(interval, 10);
      if (Number.isNaN(parsedInterval) || parsedInterval < 1 || parsedInterval > 365) {
        errors.interval = 'Interval must be between 1 and 365 days.';
      }
    }

    if (recurrence === 'WEEKLY_WEEKDAYS' && weekdays.length === 0) {
      errors.weekdays = 'Select at least one weekday.';
    }

    if (isRecurring && seriesEndDate && startInput.length >= 10) {
      const startDatePart = startInput.slice(0, 10);
      if (seriesEndDate < startDatePart) {
        errors.seriesEnd = 'Series end date must be on or after the start date.';
      }
    }

    return errors;
  };

  const focusFirstError = (errors: FormErrors) => {
    if (errors.title) {
      titleRef.current?.focus();
    } else if (errors.start) {
      startRef.current?.focus();
    } else if (errors.end) {
      endRef.current?.focus();
    } else if (errors.interval) {
      intervalRef.current?.focus();
    } else if (errors.seriesEnd) {
      seriesEndRef.current?.focus();
    }
  };

  const buildSeriesPattern = (): SeriesPattern => {
    const startDateObj = new Date(startInput);
    const endDateObj = new Date(endInput);
    const durationMinutes = Math.max(
      1,
      Math.min(1440, Math.round((endDateObj.getTime() - startDateObj.getTime()) / 60000))
    );
    const patternType: SeriesPatternType = recurrence === 'NONE' ? 'SINGLE' : recurrence;
    return {
      type: patternType,
      ...(patternType === 'DAILY_INTERVAL'
        ? { interval: Number.parseInt(interval, 10) || 1 }
        : {}),
      ...(patternType === 'WEEKLY_WEEKDAYS' ? { weekdays: [...weekdays] } : {}),
      time: startInput.slice(11, 16),
      durationMinutes,
    };
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');

    const errors = validate();
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      focusFirstError(errors);
      return;
    }

    const trimmedTitle = title.trim();
    const normalizedProjectId = projectId || null;

    if (mode === 'create') {
      try {
        if (recurrence === 'NONE') {
          await createSingleBlock({
            title: trimmedTitle,
            startDateTime: new Date(startInput).toISOString(),
            endDateTime: new Date(endInput).toISOString(),
            projectId: normalizedProjectId,
          });
        } else {
          await createRecurringSeries({
            title: trimmedTitle,
            projectId: normalizedProjectId,
            startDate: startInput.slice(0, 10),
            endDate: seriesEndDate || null,
            pattern: buildSeriesPattern(),
          });
        }
        onClose();
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : 'Could not save the time block. Please try again.'
        );
      }
      return;
    }

    if (!block) {
      setFormError('Could not save the time block. Please try again.');
      return;
    }

    if (block.seriesId !== null) {
      setScopeAction('edit');
      return;
    }

    try {
      await updateOccurrenceOnly(block.id, {
        title: trimmedTitle,
        startDateTime: new Date(startInput).toISOString(),
        endDateTime: new Date(endInput).toISOString(),
        projectId: normalizedProjectId,
      });
      onClose();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not update the time block. Please try again.'
      );
    }
  };

  const handleDeleteClick = async () => {
    if (!block) {
      return;
    }
    setFormError('');
    if (block.seriesId !== null) {
      setScopeAction('delete');
      return;
    }
    try {
      await deleteOccurrenceOnly(block.id);
      onClose();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not delete the time block. Please try again.'
      );
    }
  };

  const handleScopeSelection = async (scope: RecurrenceScope) => {
    if (!block || !scopeAction) {
      return;
    }
    setFormError('');
    const trimmedTitle = title.trim();
    const normalizedProjectId = projectId || null;

    try {
      if (scopeAction === 'edit') {
        if (scope === 'single') {
          await updateOccurrenceOnly(block.id, {
            title: trimmedTitle,
            startDateTime: new Date(startInput).toISOString(),
            endDateTime: new Date(endInput).toISOString(),
            projectId: normalizedProjectId,
          });
        } else {
          const resolvedSeries =
            seriesItem ?? (block.seriesId ? await timeBlockSeriesApi.get(block.seriesId) : null);
          if (!resolvedSeries) {
            throw new Error('Could not resolve the recurring series.');
          }
          await updateThisAndFuture(block, resolvedSeries, {
            title: trimmedTitle,
            projectId: normalizedProjectId,
            endDate: seriesEndDate || null,
            pattern: buildSeriesPattern(),
          });
        }
      } else if (scope === 'single') {
        await deleteOccurrenceOnly(block.id);
      } else {
        const resolvedSeries =
          seriesItem ?? (block.seriesId ? await timeBlockSeriesApi.get(block.seriesId) : null);
        if (!resolvedSeries) {
          throw new Error('Could not resolve the recurring series.');
        }
        await deleteThisAndFuture(block, resolvedSeries);
      }
      setScopeAction(null);
      onClose();
    } catch (error) {
      setScopeAction(null);
      setFormError(
        error instanceof Error
          ? error.message
          : 'Could not apply recurring time block changes. Please try again.'
      );
    }
  };

  const showRecurrenceFields = mode === 'create' || Boolean(block?.seriesId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close time block modal"
        onClick={() => {
          if (!isSubmitting && !scopeAction) {
            onClose();
          }
        }}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-ink/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="time-block-modal-title"
        className="relative nb-card max-h-[90vh] w-full max-w-lg overflow-y-auto overscroll-contain p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="time-block-modal-title" className="font-display text-title text-ink">
              {mode === 'create' ? 'New Time Block' : 'Edit Time Block'}
            </h2>
            {mode === 'edit' && block?.isOverride ? (
              <span className="status-badge neutral mt-2 bg-brand-peach px-2 py-0.5 text-[10px]">
                Override
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="btn-nb-secondary min-h-[36px] px-3 py-1 text-xs"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate aria-busy={isSubmitting}>
          <div>
            <label htmlFor="time-block-title" className="mb-1 block text-sm font-medium text-ink-secondary">
              Title
            </label>
            <input
              ref={titleRef}
              id="time-block-title"
              name="title"
              type="text"
              maxLength={MAX_TITLE_LENGTH}
              required
              placeholder="e.g. Deep Work"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                clearError('title');
              }}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'time-block-title-error' : undefined}
              className={`input-nb ${fieldErrors.title ? 'border-danger' : ''}`}
            />
            {fieldErrors.title ? (
              <p id="time-block-title-error" role="alert" className="mt-1 text-sm text-danger">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="time-block-project" className="mb-1 block text-sm font-medium text-ink-secondary">
              Project
            </label>
            <select
              id="time-block-project"
              name="projectId"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className="input-nb"
            >
              <option value="">No project</option>
              {selectableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="time-block-start" className="mb-1 block text-sm font-medium text-ink-secondary">
                Start
              </label>
              <input
                ref={startRef}
                id="time-block-start"
                name="startDateTime"
                type="datetime-local"
                required
                value={startInput}
                onChange={(event) => {
                  setStartInput(event.target.value);
                  clearError('start');
                  clearError('end');
                }}
                aria-invalid={Boolean(fieldErrors.start)}
                aria-describedby={fieldErrors.start ? 'time-block-start-error' : undefined}
                className={`input-nb font-mono text-sm ${fieldErrors.start ? 'border-danger' : ''}`}
              />
              {fieldErrors.start ? (
                <p id="time-block-start-error" role="alert" className="mt-1 text-sm text-danger">
                  {fieldErrors.start}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="time-block-end" className="mb-1 block text-sm font-medium text-ink-secondary">
                End
              </label>
              <input
                ref={endRef}
                id="time-block-end"
                name="endDateTime"
                type="datetime-local"
                required
                value={endInput}
                onChange={(event) => {
                  setEndInput(event.target.value);
                  clearError('end');
                }}
                aria-invalid={Boolean(fieldErrors.end)}
                aria-describedby={fieldErrors.end ? 'time-block-end-error' : undefined}
                className={`input-nb font-mono text-sm ${fieldErrors.end ? 'border-danger' : ''}`}
              />
              {fieldErrors.end ? (
                <p id="time-block-end-error" role="alert" className="mt-1 text-sm text-danger">
                  {fieldErrors.end}
                </p>
              ) : null}
            </div>
          </div>

          {showRecurrenceFields ? (
            <div className="space-y-3 rounded-xl border-2 border-brand-dark bg-brand-light p-4">
              <div>
                <label htmlFor="time-block-recurrence" className="mb-1 block text-sm font-medium text-ink-secondary">
                  Recurrence
                </label>
                <select
                  id="time-block-recurrence"
                  name="recurrence"
                  value={recurrence}
                  onChange={(event) => {
                    setRecurrence(event.target.value as RecurrenceChoice);
                    clearError('interval');
                    clearError('weekdays');
                    clearError('seriesEnd');
                  }}
                  className="input-nb"
                >
                  <option value="NONE">None (single block)</option>
                  <option value="DAILY">Daily</option>
                  <option value="DAILY_INTERVAL">Every N days</option>
                  <option value="WEEKLY_WEEKDAYS">Weekly on weekdays</option>
                </select>
              </div>

              {recurrence === 'DAILY_INTERVAL' ? (
                <div>
                  <label htmlFor="time-block-interval" className="mb-1 block text-sm font-medium text-ink-secondary">
                    Repeat every (days)
                  </label>
                  <input
                    ref={intervalRef}
                    id="time-block-interval"
                    name="interval"
                    type="number"
                    min={1}
                    max={365}
                    value={interval}
                    onChange={(event) => {
                      setInterval(event.target.value);
                      clearError('interval');
                    }}
                    aria-invalid={Boolean(fieldErrors.interval)}
                    aria-describedby={fieldErrors.interval ? 'time-block-interval-error' : undefined}
                    className={`input-nb font-mono ${fieldErrors.interval ? 'border-danger' : ''}`}
                  />
                  {fieldErrors.interval ? (
                    <p id="time-block-interval-error" role="alert" className="mt-1 text-sm text-danger">
                      {fieldErrors.interval}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {recurrence === 'WEEKLY_WEEKDAYS' ? (
                <fieldset
                  aria-describedby={fieldErrors.weekdays ? 'time-block-weekdays-error' : undefined}
                >
                  <legend className="mb-2 text-sm font-medium text-ink-secondary">
                    Repeat on
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_OPTIONS.map((option) => {
                      const checked = weekdays.includes(option.value);
                      return (
                        <label
                          key={option.value}
                          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border-2 border-brand-dark px-2.5 py-1 text-xs font-bold ${
                            checked ? 'bg-brand-peach shadow-nb-sm' : 'bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleWeekday(option.value)}
                            className="accent-brand-dark"
                          />
                          {option.label}
                        </label>
                      );
                    })}
                  </div>
                  {fieldErrors.weekdays ? (
                    <p id="time-block-weekdays-error" role="alert" className="mt-1 text-sm text-danger">
                      {fieldErrors.weekdays}
                    </p>
                  ) : null}
                </fieldset>
              ) : null}

              {recurrence !== 'NONE' ? (
                <div>
                  <label htmlFor="time-block-series-end" className="mb-1 block text-sm font-medium text-ink-secondary">
                    End date (optional)
                  </label>
                  <input
                    ref={seriesEndRef}
                    id="time-block-series-end"
                    name="seriesEndDate"
                    type="date"
                    value={seriesEndDate}
                    onChange={(event) => {
                      setSeriesEndDate(event.target.value);
                      clearError('seriesEnd');
                    }}
                    aria-invalid={Boolean(fieldErrors.seriesEnd)}
                    aria-describedby={fieldErrors.seriesEnd ? 'time-block-series-end-error' : undefined}
                    className={`input-nb font-mono text-sm ${fieldErrors.seriesEnd ? 'border-danger' : ''}`}
                  />
                  {fieldErrors.seriesEnd ? (
                    <p id="time-block-series-end-error" role="alert" className="mt-1 text-sm text-danger">
                      {fieldErrors.seriesEnd}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {mode === 'edit' && timerActionSlot ? (
            <div className="rounded-xl border-2 border-brand-dark bg-brand-light p-3">
              {timerActionSlot}
            </div>
          ) : null}

          {mode === 'edit' && checklistSlot ? (
            <div className="rounded-xl border-2 border-brand-dark bg-white p-3">
              {checklistSlot}
            </div>
          ) : null}

          {formError ? (
            <p role="alert" aria-live="polite" className="text-sm text-danger">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {mode === 'edit' ? (
              <button
                type="button"
                onClick={handleDeleteClick}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-brand-dark bg-danger-subtle px-4 py-2 text-sm font-bold text-danger shadow-nb-sm transition-transform hover:-translate-x-px hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
              >
                Delete
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="btn-nb-secondary min-h-[44px] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-nb-primary min-h-[44px] px-4 py-2 text-sm"
              >
                {isSubmitting
                  ? 'Saving...'
                  : mode === 'create'
                    ? 'Create time block'
                    : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {scopeAction && block ? (
        <RecurrenceScopeDialog
          action={scopeAction}
          blockTitle={block.title}
          isSubmitting={isSubmitting}
          onSelectScope={handleScopeSelection}
          onCancel={() => setScopeAction(null)}
        />
      ) : null}
    </div>
  );
}
