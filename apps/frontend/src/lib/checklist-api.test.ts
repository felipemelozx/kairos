import { checklistApi } from './checklist-api';
import { apiFetch } from './api';

jest.mock('./api');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

const mockItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Review pull request',
  done: false,
  createdAt: '2026-10-05T09:00:00Z',
};

describe('checklistApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists checklist items for a time block', async () => {
    mockApiFetch.mockResolvedValue({
      success: true,
      data: [mockItem],
      timestamp: '',
    } as never);

    const result = await checklistApi.list('block-1');

    expect(mockApiFetch).toHaveBeenCalledWith('/api/time-blocks/block-1/items');
    expect(result).toEqual([mockItem]);
  });

  it('returns an empty array when list data is null', async () => {
    mockApiFetch.mockResolvedValue({
      success: true,
      data: null,
      timestamp: '',
    } as never);

    const result = await checklistApi.list('block-1');

    expect(result).toEqual([]);
  });

  it('creates a checklist item via POST', async () => {
    mockApiFetch.mockResolvedValue({
      success: true,
      data: mockItem,
      timestamp: '',
    } as never);

    const result = await checklistApi.create('block-1', { title: 'Review pull request' });

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks/block-1/items',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Review pull request' }),
      })
    );
    expect(result).toEqual(mockItem);
  });

  it('throws when create returns null data', async () => {
    mockApiFetch.mockResolvedValue({
      success: true,
      data: null,
      timestamp: '',
    } as never);

    await expect(
      checklistApi.create('block-1', { title: 'Review pull request' })
    ).rejects.toThrow('Could not create the checklist item. Please try again.');
  });

  it('updates a checklist item via PATCH', async () => {
    const updatedItem = { ...mockItem, done: true };
    mockApiFetch.mockResolvedValue({
      success: true,
      data: updatedItem,
      timestamp: '',
    } as never);

    const result = await checklistApi.update('block-1', 'item-1', { done: true });

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks/block-1/items/item-1',
      expect.objectContaining({
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      })
    );
    expect(result).toEqual(updatedItem);
  });

  it('throws when update returns null data', async () => {
    mockApiFetch.mockResolvedValue({
      success: true,
      data: null,
      timestamp: '',
    } as never);

    await expect(
      checklistApi.update('block-1', 'item-1', { title: 'Updated' })
    ).rejects.toThrow('Could not update the checklist item. Please try again.');
  });

  it('deletes a checklist item via DELETE', async () => {
    mockApiFetch.mockResolvedValue(undefined as never);

    await checklistApi.remove('block-1', 'item-1');

    expect(mockApiFetch).toHaveBeenCalledWith(
      '/api/time-blocks/block-1/items/item-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
