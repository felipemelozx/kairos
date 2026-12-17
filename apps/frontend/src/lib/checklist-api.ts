import { apiFetch } from './api';

export interface ChecklistItem {
  id: string;
  timeBlockId: string;
  title: string;
  done: boolean;
  createdAt: string;
}

export interface CreateChecklistItemData {
  title: string;
}

export interface UpdateChecklistItemData {
  title?: string;
  done?: boolean;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  timestamp: string;
}

function ensureData<T>(data: T | null, fallbackMessage: string): T {
  if (data === null || data === undefined) {
    throw new Error(fallbackMessage);
  }
  return data;
}

export const checklistApi = {
  list: async (timeBlockId: string): Promise<ChecklistItem[]> => {
    const response = await apiFetch<ApiEnvelope<ChecklistItem[]>>(
      `/api/time-blocks/${timeBlockId}/items`
    );
    return response.data ?? [];
  },

  create: async (
    timeBlockId: string,
    data: CreateChecklistItemData
  ): Promise<ChecklistItem> => {
    const response = await apiFetch<ApiEnvelope<ChecklistItem>>(
      `/api/time-blocks/${timeBlockId}/items`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }
    );
    return ensureData(response.data, 'Could not create the checklist item. Please try again.');
  },

  update: async (
    timeBlockId: string,
    itemId: string,
    data: UpdateChecklistItemData
  ): Promise<ChecklistItem> => {
    const response = await apiFetch<ApiEnvelope<ChecklistItem>>(
      `/api/time-blocks/${timeBlockId}/items/${itemId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }
    );
    return ensureData(response.data, 'Could not update the checklist item. Please try again.');
  },

  remove: async (timeBlockId: string, itemId: string): Promise<void> => {
    await apiFetch(`/api/time-blocks/${timeBlockId}/items/${itemId}`, {
      method: 'DELETE',
    });
  },
};
