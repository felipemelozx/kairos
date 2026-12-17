import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChecklistItem } from './ChecklistItem';
import { ChecklistItem as ChecklistItemModel } from '@/lib/checklist-api';

const baseItem: ChecklistItemModel = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Write unit tests',
  done: false,
  createdAt: '2026-10-05T09:00:00Z',
};

describe('ChecklistItem', () => {
  it('renders unchecked item without line-through', () => {
    render(
      <ChecklistItem item={baseItem} onToggle={jest.fn()} onDelete={jest.fn()} />
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Write unit tests' });
    expect(checkbox).not.toBeChecked();

    const label = screen.getByText('Write unit tests');
    expect(label).not.toHaveClass('line-through');
  });

  it('renders checked item with line-through styling', () => {
    render(
      <ChecklistItem
        item={{ ...baseItem, done: true }}
        onToggle={jest.fn()}
        onDelete={jest.fn()}
      />
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Write unit tests' });
    expect(checkbox).toBeChecked();

    const label = screen.getByText('Write unit tests');
    expect(label).toHaveClass('line-through');
  });

  it('calls onToggle with item id when checkbox is clicked', async () => {
    const onToggle = jest.fn();
    const user = userEvent.setup();

    render(
      <ChecklistItem item={baseItem} onToggle={onToggle} onDelete={jest.fn()} />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Write unit tests' }));

    expect(onToggle).toHaveBeenCalledWith('item-1');
  });

  it('calls onDelete with item id when delete button is clicked', async () => {
    const onDelete = jest.fn();
    const user = userEvent.setup();

    render(
      <ChecklistItem item={baseItem} onToggle={jest.fn()} onDelete={onDelete} />
    );

    await user.click(screen.getByRole('button', { name: 'Delete Write unit tests' }));

    expect(onDelete).toHaveBeenCalledWith('item-1');
  });

  it('disables controls when disabled is true', () => {
    render(
      <ChecklistItem
        item={baseItem}
        onToggle={jest.fn()}
        onDelete={jest.fn()}
        disabled
      />
    );

    expect(screen.getByRole('checkbox', { name: 'Write unit tests' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Write unit tests' })).toBeDisabled();
  });
});
