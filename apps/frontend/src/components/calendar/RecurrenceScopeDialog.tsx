'use client';

import { useEffect, useRef } from 'react';

export type RecurrenceScope = 'single' | 'future';

export interface RecurrenceScopeDialogProps {
  action: 'edit' | 'delete';
  blockTitle: string;
  isSubmitting?: boolean;
  onSelectScope: (scope: RecurrenceScope) => void | Promise<void>;
  onCancel: () => void;
}

export function RecurrenceScopeDialog({
  action,
  blockTitle,
  isSubmitting = false,
  onSelectScope,
  onCancel,
}: RecurrenceScopeDialogProps) {
  const singleButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    singleButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled])'
      );
      if (!focusables || focusables.length === 0) {
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isSubmitting, onCancel]);

  const title =
    action === 'edit' ? 'Edit recurring time block' : 'Delete recurring time block';
  const description =
    action === 'edit'
      ? `Choose whether to apply your changes for "${blockTitle}" to this occurrence only (detaching it as an override) or to this and future occurrences.`
      : `Choose whether to delete only this occurrence of "${blockTitle}" or this and future occurrences.`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close recurrence scope dialog"
        onClick={() => {
          if (!isSubmitting) {
            onCancel();
          }
        }}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-ink/40"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recurrence-scope-title"
        aria-describedby="recurrence-scope-description"
        className="relative nb-card w-full max-w-md overscroll-contain p-6"
      >
        <h2 id="recurrence-scope-title" className="font-display text-title text-ink">
          {title}
        </h2>
        <p id="recurrence-scope-description" className="mt-2 text-sm text-ink-secondary">
          {description}
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <button
            ref={singleButtonRef}
            type="button"
            disabled={isSubmitting}
            onClick={() => void onSelectScope('single')}
            className="btn-nb-primary min-h-[44px] w-full justify-between px-4 py-2.5 text-left"
          >
            <span>This occurrence only</span>
            <span className="font-mono text-xs uppercase text-ink-secondary">
              {action === 'edit' ? 'Override' : 'Single'}
            </span>
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void onSelectScope('future')}
            className="btn-nb-secondary min-h-[44px] w-full justify-between px-4 py-2.5 text-left"
          >
            <span>This and future occurrences</span>
            <span className="font-mono text-xs uppercase text-ink-secondary">Series</span>
          </button>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="btn-nb-secondary min-h-[40px] px-4 py-2 text-sm"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
