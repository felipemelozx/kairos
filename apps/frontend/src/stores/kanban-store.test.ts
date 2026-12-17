import { KanbanChecklistItem, kanbanApi } from '@/lib/kanban-api';
import { useKanbanStore } from './kanban-store';

jest.mock('@/lib/kanban-api');

const mockKanbanApi = kanbanApi as jest.Mocked<typeof kanbanApi>;

const itemOne: KanbanChecklistItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Review pull request',
  done: false,
  createdAt: '2026-09-14T08:05:00Z',
  timeBlockTitle: 'Morning Deep Work',
  startDateTime: '2026-09-14T09:00:00Z',
  endDateTime: '2026-09-14T10:30:00Z',
  projectId: 'proj-1',
};

const itemTwo: KanbanChecklistItem = {
  id: 'item-2',
  timeBlockId: 'block-2',
  title: 'Draft architecture doc',
  done: true,
  createdAt: '2026-09-14T11:05:00Z',
  timeBlockTitle: 'Writing Session',
  startDateTime: '2026-09-14T13:00:00Z',
  endDateTime: '2026-09-14T14:00:00Z',
  projectId: null,
};

describe('useKanbanStore', () => {
  beforeEach(() => {
    useKanbanStore.getState().reset();
    jest.clearAllMocks();
  });

  it('initializes with default state', () => {
    const state = useKanbanStore.getState();

    expect(state.items).toEqual([]);
    expect(state.groupBy).toBe('status');
    expect(state.projectFilter).toBe('ALL');
    expect(state.horizon).toBe('week');
    expect(state.isLoading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.pendingItemIds).toEqual({});
  });

  describe('fetchKanbanItems', () => {
    it('loads aggregated items for the active horizon and clears error', async () => {
      useKanbanStore.setState({ error: 'Previous error', horizon: 'today' });
      const refDate = new Date('2026-09-14T10:00:00Z');
      mockKanbanApi.fetchAggregatedItems.mockResolvedValue([itemOne, itemTwo]);

      await useKanbanStore.getState().fetchKanbanItems(refDate);

      expect(mockKanbanApi.fetchAggregatedItems).toHaveBeenCalledWith('today', refDate);
      const state = useKanbanStore.getState();
      expect(state.items).toEqual([itemOne, itemTwo]);
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();
    });

    it('sets error and clears stale items on fetch failure', async () => {
      useKanbanStore.setState({ items: [itemOne] });
      mockKanbanApi.fetchAggregatedItems.mockRejectedValue(new Error('Network down'));

      await useKanbanStore.getState().fetchKanbanItems();

      const state = useKanbanStore.getState();
      expect(state.items).toEqual([]);
      expect(state.isLoading).toBe(false);
      expect(state.error).toBe('Network down');
    });
  });

  describe('setters and reset', () => {
    it('updates groupBy, projectFilter, and horizon and resets state', () => {
      useKanbanStore.getState().setGroupBy('project');
      useKanbanStore.getState().setProjectFilter('proj-1');
      useKanbanStore.getState().setHorizon('month');

      expect(useKanbanStore.getState().groupBy).toBe('project');
      expect(useKanbanStore.getState().projectFilter).toBe('proj-1');
      expect(useKanbanStore.getState().horizon).toBe('month');

      useKanbanStore.getState().reset();

      const resetState = useKanbanStore.getState();
      expect(resetState.groupBy).toBe('status');
      expect(resetState.projectFilter).toBe('ALL');
      expect(resetState.horizon).toBe('week');
      expect(resetState.items).toEqual([]);
      expect(resetState.error).toBeNull();
      expect(resetState.pendingItemIds).toEqual({});
    });
  });

  describe('toggleItem', () => {
    it('optimistically updates item status and clears pendingItemIds on success', async () => {
      useKanbanStore.setState({ items: [itemOne, itemTwo] });

      let resolvePatch!: (value: typeof itemOne) => void;
      mockKanbanApi.toggleChecklistItem.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolvePatch = resolve;
          })
      );

      const togglePromise = useKanbanStore.getState().toggleItem('block-1', 'item-1');

      expect(useKanbanStore.getState().items[0].done).toBe(true);
      expect(useKanbanStore.getState().pendingItemIds).toEqual({ 'item-1': true });

      resolvePatch({
        id: 'item-1',
        timeBlockId: 'block-1',
        title: 'Review pull request',
        done: true,
        createdAt: '2026-09-14T08:05:00Z',
        timeBlockTitle: 'Morning Deep Work',
        startDateTime: '2026-09-14T09:00:00Z',
        endDateTime: '2026-09-14T10:30:00Z',
        projectId: 'proj-1',
      });
      await togglePromise;

      expect(mockKanbanApi.toggleChecklistItem).toHaveBeenCalledWith('block-1', 'item-1', true);
      expect(useKanbanStore.getState().items[0].done).toBe(true);
      expect(useKanbanStore.getState().pendingItemIds).toEqual({});
      expect(useKanbanStore.getState().error).toBeNull();
    });

    it('rolls back optimistic update and sets error message when PATCH fails', async () => {
      useKanbanStore.setState({ items: [itemOne, itemTwo] });
      mockKanbanApi.toggleChecklistItem.mockRejectedValue(new Error('Failed to save item'));

      await useKanbanStore.getState().toggleItem('block-1', 'item-1');

      const state = useKanbanStore.getState();
      expect(state.items[0].done).toBe(false);
      expect(state.pendingItemIds).toEqual({});
      expect(state.error).toBe('Failed to save item');
    });

    it('ignores toggle when item is missing or already pending', async () => {
      useKanbanStore.setState({
        items: [itemOne],
        pendingItemIds: { 'item-1': true },
      });

      await useKanbanStore.getState().toggleItem('block-1', 'item-1');
      await useKanbanStore.getState().toggleItem('block-1', 'missing-id');

      expect(mockKanbanApi.toggleChecklistItem).not.toHaveBeenCalled();
    });
  });
});
