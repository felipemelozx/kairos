'use client';

import { useId } from 'react';
import { ChecklistItem as ChecklistItemModel } from '@/lib/checklist-api';

export interface ChecklistItemProps {
  item: ChecklistItemModel;
  onToggle: (itemId: string) => void;
  onDelete: (itemId: string) => void;
  disabled?: boolean;
}

export function ChecklistItem({
  item,
  onToggle,
  onDelete,
  disabled = false,
}: ChecklistItemProps) {
  const checkboxId = useId();

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-brand-dark bg-brand-light px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <input
          id={checkboxId}
          type="checkbox"
          checked={item.done}
          disabled={disabled}
          onChange={() => onToggle(item.id)}
          className="h-4 w-4 shrink-0 cursor-pointer accent-brand-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet disabled:cursor-not-allowed"
        />
        <label
          htmlFor={checkboxId}
          className={`min-w-0 flex-1 cursor-pointer break-words text-sm font-medium ${
            item.done ? 'text-ink-secondary line-through' : 'text-ink'
          }`}
        >
          {item.title}
        </label>
      </div>

      <button
        type="button"
        onClick={() => onDelete(item.id)}
        disabled={disabled}
        aria-label={`Delete ${item.title}`}
        className="inline-flex min-h-[32px] shrink-0 items-center justify-center rounded-lg border-2 border-brand-dark bg-danger-subtle px-2.5 py-1 text-xs font-bold text-danger transition-transform hover:-translate-x-px hover:-translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet disabled:cursor-not-allowed disabled:opacity-60"
      >
        Delete
      </button>
    </div>
  );
}
