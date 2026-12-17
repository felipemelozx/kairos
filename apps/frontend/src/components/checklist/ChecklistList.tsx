'use client';

import { useEffect, useId, useState } from 'react';
import { ChecklistItem as ChecklistItemModel } from '@/lib/checklist-api';
import { useChecklistStore } from '@/stores/checklist-store';
import { ChecklistItem } from './ChecklistItem';

export interface ChecklistListProps {
  timeBlockId: string;
}

const MAX_ITEM_TITLE_LENGTH = 255;
const EMPTY_ITEMS: ChecklistItemModel[] = [];

export function ChecklistList({ timeBlockId }: ChecklistListProps) {
  return <ChecklistListContent key={timeBlockId} timeBlockId={timeBlockId} />;
}

function ChecklistListContent({ timeBlockId }: ChecklistListProps) {
  const {
    itemsByBlock,
    loadingByBlock,
    errorByBlock,
    recentlyDeleted,
    fetchItems,
    addItem,
    toggleItem,
    deleteItem,
    undoDelete,
    dismissUndo,
  } = useChecklistStore();

  const [newTitle, setNewTitle] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    void fetchItems(timeBlockId);
  }, [timeBlockId, fetchItems]);

  const items = itemsByBlock[timeBlockId] ?? EMPTY_ITEMS;
  const isLoading = Boolean(loadingByBlock[timeBlockId]);
  const storeError = errorByBlock[timeBlockId] ?? null;

  const totalCount = items.length;
  const doneCount = items.filter((item) => item.done).length;
  const showUndoBanner = recentlyDeleted?.timeBlockId === timeBlockId;

  const handleAdd = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setValidationError('Checklist item title is required.');
      return;
    }
    if (trimmed.length > MAX_ITEM_TITLE_LENGTH) {
      setValidationError(
        `Checklist item title must be at most ${MAX_ITEM_TITLE_LENGTH} characters.`
      );
      return;
    }

    setValidationError('');
    setIsAdding(true);
    try {
      await addItem(timeBlockId, trimmed);
      setNewTitle('');
    } catch {
      // Store errorByBlock displays the API failure message.
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <section aria-label="Checklist" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-ink">Checklist</h3>
        {totalCount > 0 ? (
          <span className="status-badge neutral px-2 py-0.5 text-[11px]">
            {doneCount}/{totalCount} done
          </span>
        ) : null}
      </div>

      {showUndoBanner && recentlyDeleted ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-brand-dark bg-brand-peach/50 px-3 py-2 text-xs text-ink"
        >
          <span className="font-medium">
            Removed &ldquo;{recentlyDeleted.item.title}&rdquo;
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void undoDelete()}
              className="rounded-lg border-2 border-brand-dark bg-white px-2.5 py-1 font-bold text-ink shadow-nb-sm hover:bg-brand-light"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label="Dismiss undo"
              className="rounded-lg border border-brand-dark bg-transparent px-2 py-1 font-semibold text-ink-secondary hover:bg-white hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {storeError ? (
        <p role="alert" className="rounded-lg border border-danger bg-danger-subtle px-3 py-2 text-sm text-danger">
          {storeError}
        </p>
      ) : null}

      {isLoading && totalCount === 0 ? (
        <p role="status" className="text-sm text-ink-secondary">
          Loading checklist...
        </p>
      ) : totalCount === 0 ? (
        <p className="text-xs text-ink-secondary">No checklist items yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <ChecklistItem
                item={item}
                onToggle={(itemId) => void toggleItem(timeBlockId, itemId)}
                onDelete={(itemId) => void deleteItem(timeBlockId, itemId)}
              />
            </li>
          ))}
        </ul>
      )}

      <div>
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="sr-only">
            New checklist item
          </label>
          <input
            id={inputId}
            type="text"
            value={newTitle}
            maxLength={MAX_ITEM_TITLE_LENGTH}
            disabled={isAdding}
            placeholder="Add checklist item..."
            onChange={(event) => {
              setNewTitle(event.target.value);
              if (validationError) {
                setValidationError('');
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                void handleAdd();
              }
            }}
            aria-invalid={Boolean(validationError)}
            aria-describedby={validationError ? errorId : undefined}
            className={`input-nb text-sm ${validationError ? 'border-danger' : ''}`}
          />
          <button
            type="button"
            disabled={isAdding}
            onClick={() => void handleAdd()}
            className="btn-nb-secondary min-h-[44px] shrink-0 px-3 py-2 text-sm"
          >
            {isAdding ? 'Adding...' : 'Add'}
          </button>
        </div>
        {validationError ? (
          <p id={errorId} role="alert" className="mt-1 text-sm text-danger">
            {validationError}
          </p>
        ) : null}
      </div>
    </section>
  );
}
