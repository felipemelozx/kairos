import { ChecklistItem, checklistApi } from '@/lib/checklist-api';
import { useChecklistStore } from './checklist-store';

jest.mock('@/lib/checklist-api');

const mockChecklistApi = checklistApi as jest.Mocked<typeof checklistApi>;

const itemOne: ChecklistItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Draft agenda',
  done: false,
  createdAt: '2026-10-05T09:00:00Z',
};

const itemTwo: ChecklistItem = {
  id: 'item-2',
  timeBlockId: 'block-1',
  title: 'Share slides',
  done: true,
  createdAt: '2026-10-05T09:05:00Z',
};

describe('useChecklistStore', () => {
  beforeEach(() => {
    useChecklistStore.getState().reset();
    jest.clearAllMocks();
  });

  describe('fetchItems', () => {
    it('loads checklist items for a block and clears loading state', async () => {
      mockChecklistApi.list.mockResolvedValue([itemOne, itemTwo]);

      await useChecklistStore.getState().fetchItems('block-1');

      expect(mockChecklistApi.list).toHaveBeenCalledWith('block-1');
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([itemOne, itemTwo]);
      expect(useChecklistStore.getState().loadingByBlock['block-1']).toBe(false);
      expect(useChecklistStore.getState().errorByBlock['block-1']).toBeNull();
    });

    it('records error when fetchItems fails', async () => {
      mockChecklistApi.list.mockRejectedValue(new Error('Network error'));

      await useChecklistStore.getState().fetchItems('block-1');

      expect(useChecklistStore.getState().loadingByBlock['block-1']).toBe(false);
      expect(useChecklistStore.getState().errorByBlock['block-1']).toBe('Network error');
    });
  });

  describe('fetchSummariesForBlocks', () => {
    it('fetches unique block IDs with bounded concurrency and tolerates individual failures', async () => {
      let activeCount = 0;
      let maxActiveCount = 0;

      mockChecklistApi.list.mockImplementation(async (blockId) => {
        activeCount += 1;
        maxActiveCount = Math.max(maxActiveCount, activeCount);
        await new Promise((resolve) => setTimeout(resolve, 10));
        activeCount -= 1;

        if (blockId === 'block-3') {
          throw new Error('Failed block');
        }
        return [{ ...itemOne, id: `item-${blockId}`, timeBlockId: blockId }];
      });

      await useChecklistStore
        .getState()
        .fetchSummariesForBlocks(['block-1', 'block-2', 'block-1', 'block-3', 'block-4', 'block-5', 'block-6']);

      expect(mockChecklistApi.list).toHaveBeenCalledTimes(6);
      expect(maxActiveCount).toBeLessThanOrEqual(4);
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toHaveLength(1);
      expect(useChecklistStore.getState().itemsByBlock['block-6']).toHaveLength(1);
      expect(useChecklistStore.getState().itemsByBlock['block-3']).toBeUndefined();
    });

    it('does nothing when given an empty list', async () => {
      await useChecklistStore.getState().fetchSummariesForBlocks([]);
      expect(mockChecklistApi.list).not.toHaveBeenCalled();
    });
  });

  describe('addItem', () => {
    it('creates and appends a checklist item', async () => {
      mockChecklistApi.create.mockResolvedValue(itemOne);

      const result = await useChecklistStore.getState().addItem('block-1', 'Draft agenda');

      expect(mockChecklistApi.create).toHaveBeenCalledWith('block-1', { title: 'Draft agenda' });
      expect(result).toEqual(itemOne);
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([itemOne]);
    });

    it('sets error and rethrows when addItem fails', async () => {
      mockChecklistApi.create.mockRejectedValue(new Error('Validation failed'));

      await expect(
        useChecklistStore.getState().addItem('block-1', 'Draft agenda')
      ).rejects.toThrow('Validation failed');

      expect(useChecklistStore.getState().errorByBlock['block-1']).toBe('Validation failed');
    });
  });

  describe('toggleItem', () => {
    it('optimistically toggles done state and persists server response', async () => {
      useChecklistStore.setState({
        itemsByBlock: { 'block-1': [itemOne] },
      });

      let resolvePatch!: (value: ChecklistItem) => void;
      mockChecklistApi.update.mockReturnValue(
        new Promise<ChecklistItem>((resolve) => {
          resolvePatch = resolve;
        })
      );

      const pending = useChecklistStore.getState().toggleItem('block-1', 'item-1');

      expect(useChecklistStore.getState().itemsByBlock['block-1'][0].done).toBe(true);
      expect(mockChecklistApi.update).toHaveBeenCalledWith('block-1', 'item-1', { done: true });

      resolvePatch({ ...itemOne, done: true });
      await pending;

      expect(useChecklistStore.getState().itemsByBlock['block-1'][0].done).toBe(true);
      expect(useChecklistStore.getState().errorByBlock['block-1']).toBeNull();
    });

    it('rolls back optimistic toggle and sets error when PATCH fails', async () => {
      useChecklistStore.setState({
        itemsByBlock: { 'block-1': [itemOne] },
      });
      mockChecklistApi.update.mockRejectedValue(new Error('Update failed'));

      await useChecklistStore.getState().toggleItem('block-1', 'item-1');

      expect(useChecklistStore.getState().itemsByBlock['block-1'][0].done).toBe(false);
      expect(useChecklistStore.getState().errorByBlock['block-1']).toBe('Update failed');
    });
  });

  describe('deleteItem and undoDelete', () => {
    it('optimistically removes item, stores recentlyDeleted, and restores via undoDelete', async () => {
      useChecklistStore.setState({
        itemsByBlock: { 'block-1': [itemOne, itemTwo] },
      });
      mockChecklistApi.remove.mockResolvedValue(undefined);
      const recreated: ChecklistItem = {
        ...itemTwo,
        id: 'item-2-restored',
        done: false,
      };
      const updatedDone: ChecklistItem = {
        ...recreated,
        done: true,
      };
      mockChecklistApi.create.mockResolvedValue(recreated);
      mockChecklistApi.update.mockResolvedValue(updatedDone);

      await useChecklistStore.getState().deleteItem('block-1', 'item-2');

      expect(mockChecklistApi.remove).toHaveBeenCalledWith('block-1', 'item-2');
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([itemOne]);
      expect(useChecklistStore.getState().recentlyDeleted).toEqual({
        timeBlockId: 'block-1',
        item: itemTwo,
      });

      await useChecklistStore.getState().undoDelete();

      expect(mockChecklistApi.create).toHaveBeenCalledWith('block-1', { title: 'Share slides' });
      expect(mockChecklistApi.update).toHaveBeenCalledWith('block-1', 'item-2-restored', {
        done: true,
      });
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([itemOne, updatedDone]);
      expect(useChecklistStore.getState().recentlyDeleted).toBeNull();
    });

    it('restores an incomplete item on undoDelete without calling update', async () => {
      useChecklistStore.setState({
        recentlyDeleted: { timeBlockId: 'block-1', item: itemOne },
        itemsByBlock: { 'block-1': [] },
      });
      const recreated: ChecklistItem = { ...itemOne, id: 'item-1-new' };
      mockChecklistApi.create.mockResolvedValue(recreated);

      await useChecklistStore.getState().undoDelete();

      expect(mockChecklistApi.create).toHaveBeenCalledWith('block-1', { title: 'Draft agenda' });
      expect(mockChecklistApi.update).not.toHaveBeenCalled();
      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([recreated]);
      expect(useChecklistStore.getState().recentlyDeleted).toBeNull();
    });

    it('restores deleted item and clears undo when DELETE fails', async () => {
      useChecklistStore.setState({
        itemsByBlock: { 'block-1': [itemOne, itemTwo] },
      });
      mockChecklistApi.remove.mockRejectedValue(new Error('Delete failed'));

      await useChecklistStore.getState().deleteItem('block-1', 'item-1');

      expect(useChecklistStore.getState().itemsByBlock['block-1']).toEqual([itemOne, itemTwo]);
      expect(useChecklistStore.getState().recentlyDeleted).toBeNull();
      expect(useChecklistStore.getState().errorByBlock['block-1']).toBe('Delete failed');
    });

    it('dismissUndo clears recentlyDeleted', () => {
      useChecklistStore.setState({
        recentlyDeleted: { timeBlockId: 'block-1', item: itemOne },
      });

      useChecklistStore.getState().dismissUndo();

      expect(useChecklistStore.getState().recentlyDeleted).toBeNull();
    });
  });

  describe('reset', () => {
    it('clears all checklist store state', () => {
      useChecklistStore.setState({
        itemsByBlock: { 'block-1': [itemOne] },
        loadingByBlock: { 'block-1': true },
        errorByBlock: { 'block-1': 'err' },
        recentlyDeleted: { timeBlockId: 'block-1', item: itemOne },
      });

      useChecklistStore.getState().reset();

      expect(useChecklistStore.getState().itemsByBlock).toEqual({});
      expect(useChecklistStore.getState().loadingByBlock).toEqual({});
      expect(useChecklistStore.getState().errorByBlock).toEqual({});
      expect(useChecklistStore.getState().recentlyDeleted).toBeNull();
    });
  });
});
