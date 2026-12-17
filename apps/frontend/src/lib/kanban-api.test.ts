import { apiFetch } from './api';
import {
  ChecklistItemDto,
  TimeBlockDto,
  getHorizonRange,
  kanbanApi,
  mapWithConcurrency,
} from './kanban-api';

jest.mock('./api');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

function makeBlock(id: string, overrides: Partial<TimeBlockDto> = {}): TimeBlockDto {
  return {
    id,
    userId: 'user-1',
    title: `Block ${id}`,
    startDateTime: '2026-09-14T09:00:00Z',
    endDateTime: '2026-09-14T10:00:00Z',
    projectId: 'project-1',
    seriesId: null,
    isOverride: false,
    createdAt: '2026-09-14T08:00:00Z',
    ...overrides,
  };
}

function makeItem(id: string, timeBlockId: string, overrides: Partial<ChecklistItemDto> = {}): ChecklistItemDto {
  return {
    id,
    timeBlockId,
    title: `Task ${id}`,
    done: false,
    createdAt: '2026-09-14T08:05:00Z',
    ...overrides,
  };
}

describe('kanbanApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getHorizonRange', () => {
    const ref = new Date('2026-09-16T14:30:00.000Z');

    it('computes start and end of day for today', () => {
      const range = getHorizonRange('today', ref);
      const fromDate = new Date(range.from);
      const toDate = new Date(range.to);

      expect(fromDate.getHours()).toBe(0);
      expect(fromDate.getMinutes()).toBe(0);
      expect(toDate.getHours()).toBe(23);
      expect(toDate.getMinutes()).toBe(59);
      expect(toDate.getTime()).toBeGreaterThan(fromDate.getTime());
    });

    it('computes 7-day Monday-Sunday range for week', () => {
      const range = getHorizonRange('week', ref);
      const diffMs = new Date(range.to).getTime() - new Date(range.from).getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      expect(diffDays).toBeGreaterThan(6.9);
      expect(diffDays).toBeLessThanOrEqual(7.1);
    });

    it('computes 30-day forward range for month', () => {
      const range = getHorizonRange('month', ref);
      const diffMs = new Date(range.to).getTime() - new Date(range.from).getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      expect(diffDays).toBeGreaterThan(30);
      expect(diffDays).toBeLessThanOrEqual(31.1);
    });
  });

  describe('mapWithConcurrency', () => {
    it('processes items in bounded chunks without exceeding concurrency limit', async () => {
      let inFlight = 0;
      let maxInFlight = 0;

      const inputs = Array.from({ length: 14 }, (_, index) => index);
      const outputs = await mapWithConcurrency(inputs, 6, async (value) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
        inFlight -= 1;
        return value * 2;
      });

      expect(maxInFlight).toBeLessThanOrEqual(6);
      expect(outputs).toEqual(inputs.map((v) => v * 2));
    });
  });

  describe('fetchAggregatedItems', () => {
    it('fetches time blocks for horizon and aggregates checklist items with block context', async () => {
      const block1 = makeBlock('block-1', {
        title: 'Morning Focus',
        startDateTime: '2026-09-14T09:00:00Z',
        endDateTime: '2026-09-14T10:30:00Z',
        projectId: 'proj-a',
      });
      const block2 = makeBlock('block-2', {
        title: 'Afternoon Review',
        startDateTime: '2026-09-14T14:00:00Z',
        endDateTime: '2026-09-14T15:00:00Z',
        projectId: null,
      });

      mockApiFetch.mockImplementation(async (url: string) => {
        if (url.startsWith('/api/time-blocks?')) {
          return { success: true, data: [block2, block1], timestamp: '2026-09-14T00:00:00Z' };
        }
        if (url === '/api/time-blocks/block-1/items') {
          return {
            success: true,
            data: [
              makeItem('item-2', 'block-1', { title: 'Second', createdAt: '2026-09-14T08:10:00Z' }),
              makeItem('item-1', 'block-1', { title: 'First', createdAt: '2026-09-14T08:05:00Z', done: true }),
            ],
            timestamp: '2026-09-14T00:00:00Z',
          };
        }
        if (url === '/api/time-blocks/block-2/items') {
          return {
            success: true,
            data: [makeItem('item-3', 'block-2', { title: 'Write notes' })],
            timestamp: '2026-09-14T00:00:00Z',
          };
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const items = await kanbanApi.fetchAggregatedItems('week', new Date('2026-09-14T12:00:00Z'));

      expect(mockApiFetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/time-blocks\?from=.*&to=/));
      expect(mockApiFetch).toHaveBeenCalledWith('/api/time-blocks/block-1/items');
      expect(mockApiFetch).toHaveBeenCalledWith('/api/time-blocks/block-2/items');

      expect(items).toEqual([
        {
          id: 'item-1',
          timeBlockId: 'block-1',
          title: 'First',
          done: true,
          createdAt: '2026-09-14T08:05:00Z',
          timeBlockTitle: 'Morning Focus',
          startDateTime: '2026-09-14T09:00:00Z',
          endDateTime: '2026-09-14T10:30:00Z',
          projectId: 'proj-a',
        },
        {
          id: 'item-2',
          timeBlockId: 'block-1',
          title: 'Second',
          done: false,
          createdAt: '2026-09-14T08:10:00Z',
          timeBlockTitle: 'Morning Focus',
          startDateTime: '2026-09-14T09:00:00Z',
          endDateTime: '2026-09-14T10:30:00Z',
          projectId: 'proj-a',
        },
        {
          id: 'item-3',
          timeBlockId: 'block-2',
          title: 'Write notes',
          done: false,
          createdAt: '2026-09-14T08:05:00Z',
          timeBlockTitle: 'Afternoon Review',
          startDateTime: '2026-09-14T14:00:00Z',
          endDateTime: '2026-09-14T15:00:00Z',
          projectId: null,
        },
      ]);
    });

    it('returns empty array immediately when no time blocks exist', async () => {
      mockApiFetch.mockResolvedValue({ success: true, data: [], timestamp: '2026-09-14T00:00:00Z' } as never);

      const items = await kanbanApi.fetchAggregatedItems('today');

      expect(items).toEqual([]);
      expect(mockApiFetch).toHaveBeenCalledTimes(1);
    });

    it('processes more than 6 time blocks using bounded concurrency chunks', async () => {
      const blocks = Array.from({ length: 8 }, (_, index) => makeBlock(`block-${index + 1}`));
      let activeRequests = 0;
      let maxActiveRequests = 0;

      mockApiFetch.mockImplementation(async (url: string) => {
        if (url.startsWith('/api/time-blocks?')) {
          return { success: true, data: blocks, timestamp: '2026-09-14T00:00:00Z' };
        }
        activeRequests += 1;
        maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
        await new Promise((resolve) => setTimeout(resolve, 5));
        activeRequests -= 1;
        const match = url.match(/\/api\/time-blocks\/([^/]+)\/items/);
        const blockId = match ? match[1] : 'unknown';
        return {
          success: true,
          data: [makeItem(`item-${blockId}`, blockId)],
          timestamp: '2026-09-14T00:00:00Z',
        };
      });

      const items = await kanbanApi.fetchAggregatedItems('month');

      expect(maxActiveRequests).toBeLessThanOrEqual(6);
      expect(items).toHaveLength(8);
    });
  });

  describe('toggleChecklistItem', () => {
    it('PATCHes /api/time-blocks/{timeBlockId}/items/{itemId} with done status', async () => {
      const updated = makeItem('item-1', 'block-1', { done: true });
      mockApiFetch.mockResolvedValue({ success: true, data: updated, timestamp: '2026-09-14T00:00:00Z' } as never);

      const result = await kanbanApi.toggleChecklistItem('block-1', 'item-1', true);

      expect(mockApiFetch).toHaveBeenCalledWith(
        '/api/time-blocks/block-1/items/item-1',
        expect.objectContaining({
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ done: true }),
        })
      );
      expect(result).toEqual(updated);
    });

    it('throws when response data is null', async () => {
      mockApiFetch.mockResolvedValue({ success: false, data: null, timestamp: '2026-09-14T00:00:00Z' } as never);

      await expect(kanbanApi.toggleChecklistItem('block-1', 'item-1', true)).rejects.toThrow(
        'Could not update the checklist item. Please try again.'
      );
    });
  });
});
