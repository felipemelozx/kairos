import { create } from 'zustand';
import { ChecklistItem, checklistApi } from '@/lib/checklist-api';

export interface RecentlyDeletedChecklistItem {
  timeBlockId: string;
  item: ChecklistItem;
}

interface ChecklistState {
  itemsByBlock: Record<string, ChecklistItem[]>;
  loadingByBlock: Record<string, boolean>;
  errorByBlock: Record<string, string | null>;
  recentlyDeleted: RecentlyDeletedChecklistItem | null;
  fetchItems: (timeBlockId: string) => Promise<void>;
  fetchSummariesForBlocks: (timeBlockIds: string[]) => Promise<void>;
  addItem: (timeBlockId: string, title: string) => Promise<ChecklistItem>;
  toggleItem: (timeBlockId: string, itemId: string) => Promise<void>;
  deleteItem: (timeBlockId: string, itemId: string) => Promise<void>;
  undoDelete: () => Promise<void>;
  dismissUndo: () => void;
  reset: () => void;
}

const LOAD_ERROR = 'Could not load checklist items. Please try again.';
const CREATE_ERROR = 'Could not create checklist item. Please try again.';
const UPDATE_ERROR = 'Could not update checklist item. Please try again.';
const DELETE_ERROR = 'Could not delete checklist item. Please try again.';
const UNDO_ERROR = 'Could not restore checklist item. Please try again.';
const SUMMARY_CONCURRENCY = 4;

export const useChecklistStore = create<ChecklistState>((set, get) => ({
  itemsByBlock: {},
  loadingByBlock: {},
  errorByBlock: {},
  recentlyDeleted: null,

  fetchItems: async (timeBlockId) => {
    set((state) => ({
      loadingByBlock: { ...state.loadingByBlock, [timeBlockId]: true },
      errorByBlock: { ...state.errorByBlock, [timeBlockId]: null },
    }));
    try {
      const items = await checklistApi.list(timeBlockId);
      set((state) => ({
        itemsByBlock: { ...state.itemsByBlock, [timeBlockId]: items },
        loadingByBlock: { ...state.loadingByBlock, [timeBlockId]: false },
      }));
    } catch (error) {
      set((state) => ({
        loadingByBlock: { ...state.loadingByBlock, [timeBlockId]: false },
        errorByBlock: {
          ...state.errorByBlock,
          [timeBlockId]: error instanceof Error ? error.message : LOAD_ERROR,
        },
      }));
    }
  },

  fetchSummariesForBlocks: async (timeBlockIds) => {
    const uniqueIds = Array.from(new Set(timeBlockIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return;
    }

    let cursor = 0;
    const workerCount = Math.min(SUMMARY_CONCURRENCY, uniqueIds.length);

    const runWorker = async () => {
      while (cursor < uniqueIds.length) {
        const blockId = uniqueIds[cursor];
        cursor += 1;
        try {
          const items = await checklistApi.list(blockId);
          set((state) => ({
            itemsByBlock: { ...state.itemsByBlock, [blockId]: items },
          }));
        } catch {
          // Keep summary batch resilient if an individual block fetch fails.
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  },

  addItem: async (timeBlockId, title) => {
    set((state) => ({
      errorByBlock: { ...state.errorByBlock, [timeBlockId]: null },
    }));
    try {
      const created = await checklistApi.create(timeBlockId, { title });
      set((state) => ({
        itemsByBlock: {
          ...state.itemsByBlock,
          [timeBlockId]: [...(state.itemsByBlock[timeBlockId] ?? []), created],
        },
      }));
      return created;
    } catch (error) {
      set((state) => ({
        errorByBlock: {
          ...state.errorByBlock,
          [timeBlockId]: error instanceof Error ? error.message : CREATE_ERROR,
        },
      }));
      throw error;
    }
  },

  toggleItem: async (timeBlockId, itemId) => {
    const items = get().itemsByBlock[timeBlockId] ?? [];
    const target = items.find((item) => item.id === itemId);
    if (!target) {
      return;
    }

    const previousDone = target.done;
    const nextDone = !previousDone;

    set((state) => ({
      itemsByBlock: {
        ...state.itemsByBlock,
        [timeBlockId]: (state.itemsByBlock[timeBlockId] ?? []).map((item) =>
          item.id === itemId ? { ...item, done: nextDone } : item
        ),
      },
      errorByBlock: { ...state.errorByBlock, [timeBlockId]: null },
    }));

    try {
      const updated = await checklistApi.update(timeBlockId, itemId, { done: nextDone });
      set((state) => ({
        itemsByBlock: {
          ...state.itemsByBlock,
          [timeBlockId]: (state.itemsByBlock[timeBlockId] ?? []).map((item) =>
            item.id === itemId ? updated : item
          ),
        },
      }));
    } catch (error) {
      set((state) => ({
        itemsByBlock: {
          ...state.itemsByBlock,
          [timeBlockId]: (state.itemsByBlock[timeBlockId] ?? []).map((item) =>
            item.id === itemId ? { ...item, done: previousDone } : item
          ),
        },
        errorByBlock: {
          ...state.errorByBlock,
          [timeBlockId]: error instanceof Error ? error.message : UPDATE_ERROR,
        },
      }));
    }
  },

  deleteItem: async (timeBlockId, itemId) => {
    const items = get().itemsByBlock[timeBlockId] ?? [];
    const index = items.findIndex((item) => item.id === itemId);
    if (index === -1) {
      return;
    }

    const removedItem = items[index];

    set((state) => ({
      itemsByBlock: {
        ...state.itemsByBlock,
        [timeBlockId]: (state.itemsByBlock[timeBlockId] ?? []).filter((item) => item.id !== itemId),
      },
      errorByBlock: { ...state.errorByBlock, [timeBlockId]: null },
      recentlyDeleted: { timeBlockId, item: removedItem },
    }));

    try {
      await checklistApi.remove(timeBlockId, itemId);
    } catch (error) {
      set((state) => {
        const current = state.itemsByBlock[timeBlockId] ?? [];
        const alreadyPresent = current.some((item) => item.id === itemId);
        let restoredList = current;
        if (!alreadyPresent) {
          const insertAt = Math.min(index, current.length);
          restoredList = [
            ...current.slice(0, insertAt),
            removedItem,
            ...current.slice(insertAt),
          ];
        }
        const shouldClearUndo = state.recentlyDeleted?.item.id === itemId;
        return {
          itemsByBlock: {
            ...state.itemsByBlock,
            [timeBlockId]: restoredList,
          },
          recentlyDeleted: shouldClearUndo ? null : state.recentlyDeleted,
          errorByBlock: {
            ...state.errorByBlock,
            [timeBlockId]: error instanceof Error ? error.message : DELETE_ERROR,
          },
        };
      });
    }
  },

  undoDelete: async () => {
    const pending = get().recentlyDeleted;
    if (!pending) {
      return;
    }

    const { timeBlockId, item } = pending;
    set((state) => ({
      recentlyDeleted: null,
      errorByBlock: { ...state.errorByBlock, [timeBlockId]: null },
    }));

    try {
      const created = await checklistApi.create(timeBlockId, { title: item.title });
      const restored = item.done
        ? await checklistApi.update(timeBlockId, created.id, { done: true })
        : created;
      set((state) => ({
        itemsByBlock: {
          ...state.itemsByBlock,
          [timeBlockId]: [...(state.itemsByBlock[timeBlockId] ?? []), restored],
        },
      }));
    } catch (error) {
      set((state) => ({
        recentlyDeleted: pending,
        errorByBlock: {
          ...state.errorByBlock,
          [timeBlockId]: error instanceof Error ? error.message : UNDO_ERROR,
        },
      }));
    }
  },

  dismissUndo: () => {
    set({ recentlyDeleted: null });
  },

  reset: () => {
    set({
      itemsByBlock: {},
      loadingByBlock: {},
      errorByBlock: {},
      recentlyDeleted: null,
    });
  },
}));
