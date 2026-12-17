'use client';

import { KanbanChecklistItem } from '@/lib/kanban-api';
import { Project } from '@/lib/projects-api';

interface KanbanItemCardProps {
  item: KanbanChecklistItem;
  project?: Project | null;
  isPending?: boolean;
  onToggle: (timeBlockId: string, itemId: string) => void;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatBlockSchedule(startDateTime: string, endDateTime: string): string {
  const start = new Date(startDateTime);
  const end = new Date(endDateTime);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Schedule unavailable';
  }

  return `${dateFormatter.format(start)} | ${timeFormatter.format(start)} - ${timeFormatter.format(end)}`;
}

export function KanbanItemCard({
  item,
  project = null,
  isPending = false,
  onToggle,
}: KanbanItemCardProps) {
  const checkboxId = `kanban-item-${item.id}`;
  const scheduleLabel = formatBlockSchedule(item.startDateTime, item.endDateTime);

  return (
    <article
      className={`nb-card nb-card-hover flex flex-col gap-3 p-4 ${
        item.done ? 'bg-brand-light opacity-90' : 'bg-white'
      }`}
    >
      <div className="flex items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={item.done}
          disabled={isPending}
          onChange={() => onToggle(item.timeBlockId, item.id)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-2 border-brand-dark accent-[#0F766E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet disabled:cursor-not-allowed disabled:opacity-60"
        />
        <label
          htmlFor={checkboxId}
          className={`min-h-[24px] flex-1 cursor-pointer break-words text-sm font-semibold leading-snug [overflow-wrap:anywhere] ${
            item.done ? 'line-through text-ink-secondary' : 'text-ink'
          }`}
        >
          {item.title}
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="min-w-0 flex-1">
          <p
            title={item.timeBlockTitle}
            className="truncate text-xs font-medium text-ink-secondary"
          >
            {item.timeBlockTitle}
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-secondary">
            {scheduleLabel}
          </p>
        </div>

        {project ? (
          <span className="status-badge neutral max-w-full">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-pill border border-brand-dark"
              style={{ backgroundColor: project.color }}
            />
            <span className="truncate">{project.name}</span>
          </span>
        ) : (
          <span className="status-badge neutral">Unassigned</span>
        )}
      </div>
    </article>
  );
}
