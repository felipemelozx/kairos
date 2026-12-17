import { create } from 'zustand';
import { KanbanChecklistItem, KanbanHorizon, kanbanApi } from '@/lib/kanban-api';

export type KanbanGroupBy = 'status' | 'project';

interface KanbanState {
  items: KanbanChecklistItem[];
  groupBy: KanbanGroupBy;
  projectFilter: string;
  horizon: KanbanHorizon;
  isLoading: boolean;
  error: string | null;
  pendingItemIds: Record<string, boolean>;
  fetchKanbanItems: (referenceDate?: Date) => Promise<void>;
  setGroupBy: (groupBy: KanbanGroupBy) => void;
  setProjectFilter: (projectFilter: string) => void;
  setHorizon: (horizon: KanbanHorizon) => void;
  toggleItem: (timeBlockId: string, itemId: string) => Promise<void>;
  reset: () => void;
}

const LOAD_ERROR = 'Could not load Kanban items. Please try again.';
const TOGGLE_ERROR = 'Could not update the checklist item. Please try again.';

let fetchSequence = 0;

export const useKanbanStore = create<KanbanState>((set, get) => ({
  items: [],
  groupBy: 'status',
  projectFilter: 'ALL',
  horizon: 'week',
  isLoading: false,
  error: null,
  pendingItemIds: {},

  fetchKanbanItems: async (referenceDate?: Date) => {
    const requestId = ++fetchSequence;
    const { horizon } = get();
    set({ isLoading: true, error: null });
    try {
      const items = await kanbanApi.fetchAggregatedItems(horizon, referenceDate);
      if (requestId !== fetchSequence) {
        return;
      }
      set({ items, isLoading: false, error: null });
    } catch (error) {
      if (requestId !== fetchSequence) {
        return;
      }
      set({
        items: [],
        isLoading: false,
        error: error instanceof Error ? error.message : LOAD_ERROR,
      });
    }
  },

  setGroupBy: (groupBy: KanbanGroupBy) => {
    set({ groupBy });
  },

  setProjectFilter: (projectFilter: string) => {
    set({ projectFilter });
  },

  setHorizon: (horizon: KanbanHorizon) => {
    set({ horizon });
  },

  toggleItem: async (timeBlockId: string, itemId: string) => {
    const state = get();
    if (state.pendingItemIds[itemId]) {
      return;
    }

    const target = state.items.find(
      (item) => item.id === itemId && item.timeBlockId === timeBlockId
    );
    if (!target) {
      return;
    }

    const previousDone = target.done;
    const nextDone = !previousDone;

    set((current) => ({
      error: null,
      pendingItemIds: { ...current.pendingItemIds, [itemId]: true },
      items: current.items.map((item) =>
        item.id === itemId && item.timeBlockId === timeBlockId
          ? { ...item, done: nextDone }
          : item
      ),
    }));

    try {
      const updated = await kanbanApi.toggleChecklistItem(timeBlockId, itemId, nextDone);
      set((current) => {
        const nextPending = { ...current.pendingItemIds };
        delete nextPending[itemId];
        return {
          pendingItemIds: nextPending,
          items: current.items.map((item) =>
            item.id === itemId && item.timeBlockId === timeBlockId
              ? { ...item, done: updated.done, title: updated.title }
              : item
          ),
        };
      });
    } catch (error) {
      set((current) => {
        const nextPending = { ...current.pendingItemIds };
        delete nextPending[itemId];
        return {
          pendingItemIds: nextPending,
          error: error instanceof Error ? error.message : TOGGLE_ERROR,
          items: current.items.map((item) =>
            item.id === itemId && item.timeBlockId === timeBlockId
              ? { ...item, done: previousDone }
              : item
          ),
        };
      });
    }
  },

  reset: () => {
    fetchSequence += 1;
    set({
      items: [],
      groupBy: 'status',
      projectFilter: 'ALL',
      horizon: 'week',
      isLoading: false,
      error: null,
      pendingItemIds: {},
    });
  },
}));
