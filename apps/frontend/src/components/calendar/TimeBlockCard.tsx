'use client';

import { format, parseISO } from 'date-fns';
import { Project } from '@/lib/projects-api';
import { TimeBlock } from '@/lib/time-blocks-api';

export interface TimeBlockCardProps {
  block: TimeBlock;
  project?: Project | null;
  onClick?: (block: TimeBlock) => void;
  badgeSlot?: React.ReactNode;
  actionsSlot?: React.ReactNode;
  compact?: boolean;
}

function formatTimeRange(startIso: string, endIso: string): string {
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return '--:-- - --:--';
  }
  return `${format(start, 'HH:mm')} - ${format(end, 'HH:mm')}`;
}

export function TimeBlockCard({
  block,
  project = null,
  onClick,
  badgeSlot,
  actionsSlot,
  compact = false,
}: TimeBlockCardProps) {
  const timeRange = formatTimeRange(block.startDateTime, block.endDateTime);
  const isRecurring = block.seriesId !== null;
  const isOverride = block.isOverride;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 rounded-lg border-2 border-brand-dark bg-white px-2 py-1 shadow-nb-sm transition-transform hover:-translate-x-px hover:-translate-y-px">
        {project ? (
          <span
            data-testid="block-project-color"
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-pill border border-brand-dark"
            style={{ backgroundColor: project.color }}
          />
        ) : null}
        <button
          type="button"
          onClick={() => onClick?.(block)}
          aria-label={`${block.title}, ${timeRange}`}
          className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet rounded"
        >
          <span className="block truncate text-xs font-bold text-ink">{block.title}</span>
          <span className="block font-mono text-[11px] tabular-nums text-ink-secondary">
            {timeRange}
          </span>
        </button>
        {badgeSlot}
        {actionsSlot}
      </div>
    );
  }

  return (
    <article className="nb-card nb-card-hover relative overflow-hidden p-3">
      {project ? (
        <div
          data-testid="block-project-color"
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ backgroundColor: project.color }}
        />
      ) : null}

      <div className={project ? 'pl-2.5' : ''}>
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onClick?.(block)}
            aria-label={`${block.title}, ${timeRange}`}
            className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet rounded-md"
          >
            <p className="truncate font-display text-sm font-bold text-ink">{block.title}</p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-secondary">
              {timeRange}
            </p>
          </button>
          {actionsSlot ? <div className="shrink-0">{actionsSlot}</div> : null}
        </div>

        {(project || isRecurring || isOverride || badgeSlot) ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {project ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-dark bg-brand-light px-2 py-0.5 text-[11px] font-semibold text-ink">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-pill"
                  style={{ backgroundColor: project.color }}
                />
                {project.name}
              </span>
            ) : null}
            {isRecurring ? (
              <span className="status-badge new px-2 py-0.5 text-[10px]">Recurring</span>
            ) : null}
            {isOverride ? (
              <span className="status-badge neutral bg-brand-peach px-2 py-0.5 text-[10px]">
                Override
              </span>
            ) : null}
            {badgeSlot}
          </div>
        ) : null}
      </div>
    </article>
  );
}
