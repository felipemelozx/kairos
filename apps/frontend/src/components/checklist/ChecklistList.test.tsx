import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChecklistList } from './ChecklistList';
import { ChecklistItem } from '@/lib/checklist-api';
import { useChecklistStore } from '@/stores/checklist-store';

jest.mock('@/stores/checklist-store');

const mockUseChecklistStore = useChecklistStore as unknown as jest.Mock;

const itemOne: ChecklistItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Prepare outline',
  done: true,
  createdAt: '2026-10-05T09:00:00Z',
};

const itemTwo: ChecklistItem = {
  id: 'item-2',
  timeBlockId: 'block-1',
  title: 'Send invite',
  done: false,
  createdAt: '2026-10-05T09:05:00Z',
};

describe('ChecklistList', () => {
  const fetchItems = jest.fn().mockResolvedValue(undefined);
  const addItem = jest.fn().mockResolvedValue(itemTwo);
  const toggleItem = jest.fn().mockResolvedValue(undefined);
  const deleteItem = jest.fn().mockResolvedValue(undefined);
  const undoDelete = jest.fn().mockResolvedValue(undefined);
  const dismissUndo = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseChecklistStore.mockReturnValue({
      itemsByBlock: { 'block-1': [itemOne, itemTwo] },
      loadingByBlock: { 'block-1': false },
      errorByBlock: { 'block-1': null },
      recentlyDeleted: null,
      fetchItems,
      addItem,
      toggleItem,
      deleteItem,
      undoDelete,
      dismissUndo,
    });
  });

  it('fetches checklist items on mount and renders progress summary', () => {
    render(<ChecklistList timeBlockId="block-1" />);

    expect(fetchItems).toHaveBeenCalledWith('block-1');
    expect(screen.getByText('1/2 done')).toBeInTheDocument();
    expect(screen.getByText('Prepare outline')).toBeInTheDocument();
    expect(screen.getByText('Send invite')).toBeInTheDocument();
  });

  it('refetches when timeBlockId changes', () => {
    const { rerender } = render(<ChecklistList timeBlockId="block-1" />);
    rerender(<ChecklistList timeBlockId="block-2" />);

    expect(fetchItems).toHaveBeenCalledWith('block-1');
    expect(fetchItems).toHaveBeenCalledWith('block-2');
  });

  it('renders loading state when loading with no items', () => {
    mockUseChecklistStore.mockReturnValue({
      ...mockUseChecklistStore(),
      itemsByBlock: {},
      loadingByBlock: { 'block-1': true },
    });

    render(<ChecklistList timeBlockId="block-1" />);

    expect(screen.getByText('Loading checklist...')).toBeInTheDocument();
  });

  it('renders empty state when block has no items', () => {
    mockUseChecklistStore.mockReturnValue({
      ...mockUseChecklistStore(),
      itemsByBlock: { 'block-1': [] },
      loadingByBlock: { 'block-1': false },
    });

    render(<ChecklistList timeBlockId="block-1" />);

    expect(screen.getByText('No checklist items yet.')).toBeInTheDocument();
    expect(screen.queryByText(/done$/i)).not.toBeInTheDocument();
  });

  it('renders store error state', () => {
    mockUseChecklistStore.mockReturnValue({
      ...mockUseChecklistStore(),
      errorByBlock: { 'block-1': 'Could not update checklist item.' },
    });

    render(<ChecklistList timeBlockId="block-1" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not update checklist item.');
  });

  it('adds an item when clicking Add button and clears the input', async () => {
    const user = userEvent.setup();
    render(<ChecklistList timeBlockId="block-1" />);

    const input = screen.getByLabelText('New checklist item');
    await user.type(input, '  Review notes  ');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(addItem).toHaveBeenCalledWith('block-1', 'Review notes');
    expect(input).toHaveValue('');
  });

  it('adds an item on Enter without submitting an enclosing form', async () => {
    const onParentSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
    const user = userEvent.setup();

    render(
      <form onSubmit={onParentSubmit}>
        <ChecklistList timeBlockId="block-1" />
      </form>
    );

    const input = screen.getByLabelText('New checklist item');
    await user.type(input, 'Submit via enter{Enter}');

    expect(addItem).toHaveBeenCalledWith('block-1', 'Submit via enter');
    expect(onParentSubmit).not.toHaveBeenCalled();
  });

  it('validates empty/blank input and max 255 character limit', async () => {
    const user = userEvent.setup();
    render(<ChecklistList timeBlockId="block-1" />);

    const input = screen.getByLabelText('New checklist item');
    await user.type(input, '   ');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Checklist item title is required.');
    expect(addItem).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'a'.repeat(256) } });
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Checklist item title must be at most 255 characters.'
    );
    expect(addItem).not.toHaveBeenCalled();
  });

  it('delegates toggle and delete actions to the store', async () => {
    const user = userEvent.setup();
    render(<ChecklistList timeBlockId="block-1" />);

    await user.click(screen.getByRole('checkbox', { name: 'Send invite' }));
    expect(toggleItem).toHaveBeenCalledWith('block-1', 'item-2');

    await user.click(screen.getByRole('button', { name: 'Delete Prepare outline' }));
    expect(deleteItem).toHaveBeenCalledWith('block-1', 'item-1');
  });

  it('renders undo banner for matching block and triggers undoDelete / dismissUndo', async () => {
    const user = userEvent.setup();
    mockUseChecklistStore.mockReturnValue({
      ...mockUseChecklistStore(),
      recentlyDeleted: { timeBlockId: 'block-1', item: itemOne },
    });

    render(<ChecklistList timeBlockId="block-1" />);

    expect(screen.getByText(/Removed/i)).toHaveTextContent('Prepare outline');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undoDelete).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Dismiss undo' }));
    expect(dismissUndo).toHaveBeenCalled();
  });

  it('does not show undo banner for a different timeBlockId', () => {
    mockUseChecklistStore.mockReturnValue({
      ...mockUseChecklistStore(),
      recentlyDeleted: { timeBlockId: 'block-other', item: itemOne },
    });

    render(<ChecklistList timeBlockId="block-1" />);

    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });
});
