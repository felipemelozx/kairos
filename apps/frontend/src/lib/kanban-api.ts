import { addDays, endOfDay, endOfWeek, startOfDay, startOfWeek } from 'date-fns';
import { apiFetch } from './api';

export type KanbanHorizon = 'today' | 'week' | 'month';

export interface TimeBlockDto {
  id: string;
  userId: string;
  title: string;
  startDateTime: string;
  endDateTime: string;
  projectId: string | null;
  seriesId: string | null;
  isOverride: boolean;
  createdAt: string;
}

export interface ChecklistItemDto {
  id: string;
  timeBlockId: string;
  title: string;
  done: boolean;
  createdAt: string;
}

export interface KanbanChecklistItem {
  id: string;
  timeBlockId: string;
  title: string;
  done: boolean;
  createdAt: string;
  timeBlockTitle: string;
  startDateTime: string;
  endDateTime: string;
  projectId: string | null;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  timestamp: string;
}

const CONCURRENCY_LIMIT = 6;

function ensureData<T>(data: T | null, fallbackMessage: string): T {
  if (data === null || data === undefined) {
    throw new Error(fallbackMessage);
  }
  return data;
}

export function getHorizonRange(
  horizon: KanbanHorizon,
  referenceDate: Date = new Date()
): { from: string; to: string } {
  if (horizon === 'today') {
    return {
      from: startOfDay(referenceDate).toISOString(),
      to: endOfDay(referenceDate).toISOString(),
    };
  }

  if (horizon === 'week') {
    return {
      from: startOfWeek(referenceDate, { weekStartsOn: 1 }).toISOString(),
      to: endOfWeek(referenceDate, { weekStartsOn: 1 }).toISOString(),
    };
  }

  return {
    from: startOfDay(referenceDate).toISOString(),
    to: endOfDay(addDays(referenceDate, 30)).toISOString(),
  };
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const safeLimit = Math.max(1, limit);
  const results: R[] = [];
  for (let i = 0; i < items.length; i += safeLimit) {
    const chunk = items.slice(i, i + safeLimit);
    const chunkResults = await Promise.all(chunk.map(worker));
    results.push(...chunkResults);
  }
  return results;
}

function compareTimestamp(a: string, b: string): number {
  const parsedA = Date.parse(a);
  const parsedB = Date.parse(b);
  if (Number.isNaN(parsedA) || Number.isNaN(parsedB)) {
    return a.localeCompare(b);
  }
  return parsedA - parsedB;
}

export const kanbanApi = {
  listTimeBlocks: async (from: string, to: string): Promise<TimeBlockDto[]> => {
    const params = new URLSearchParams({ from, to });
    const response = await apiFetch<ApiEnvelope<TimeBlockDto[]>>(
      `/api/time-blocks?${params.toString()}`
    );
    return response.data ?? [];
  },

  listChecklistItems: async (timeBlockId: string): Promise<ChecklistItemDto[]> => {
    const response = await apiFetch<ApiEnvelope<ChecklistItemDto[]>>(
      `/api/time-blocks/${timeBlockId}/items`
    );
    return response.data ?? [];
  },

  fetchAggregatedItems: async (
    horizon: KanbanHorizon,
    referenceDate: Date = new Date()
  ): Promise<KanbanChecklistItem[]> => {
    const { from, to } = getHorizonRange(horizon, referenceDate);
    const blocks = await kanbanApi.listTimeBlocks(from, to);

    if (blocks.length === 0) {
      return [];
    }

    const groupedItems = await mapWithConcurrency(
      blocks,
      CONCURRENCY_LIMIT,
      async (block): Promise<KanbanChecklistItem[]> => {
        const items = await kanbanApi.listChecklistItems(block.id);
        return items.map((item) => ({
          id: item.id,
          timeBlockId: item.timeBlockId,
          title: item.title,
          done: item.done,
          createdAt: item.createdAt,
          timeBlockTitle: block.title,
          startDateTime: block.startDateTime,
          endDateTime: block.endDateTime,
          projectId: block.projectId ?? null,
        }));
      }
    );

    return groupedItems.flat().sort((a, b) => {
      const startDiff = compareTimestamp(a.startDateTime, b.startDateTime);
      if (startDiff !== 0) {
        return startDiff;
      }
      return compareTimestamp(a.createdAt, b.createdAt);
    });
  },

  toggleChecklistItem: async (
    timeBlockId: string,
    itemId: string,
    done: boolean
  ): Promise<ChecklistItemDto> => {
    const response = await apiFetch<ApiEnvelope<ChecklistItemDto>>(
      `/api/time-blocks/${timeBlockId}/items/${itemId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done }),
      }
    );
    return ensureData(response.data, 'Could not update the checklist item. Please try again.');
  },
};
