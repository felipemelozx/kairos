import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecurrenceScopeDialog } from './RecurrenceScopeDialog';

describe('RecurrenceScopeDialog', () => {
  it('renders edit scope options and selects single occurrence', async () => {
    const onSelectScope = jest.fn();
    const onCancel = jest.fn();
    const user = userEvent.setup();

    render(
      <RecurrenceScopeDialog
        action="edit"
        blockTitle="Daily Standup"
        onSelectScope={onSelectScope}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Edit recurring time block' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /this occurrence only/i }));

    expect(onSelectScope).toHaveBeenCalledWith('single');
  });

  it('renders delete scope options and selects this and future occurrences', async () => {
    const onSelectScope = jest.fn();
    const onCancel = jest.fn();
    const user = userEvent.setup();

    render(
      <RecurrenceScopeDialog
        action="delete"
        blockTitle="Daily Standup"
        onSelectScope={onSelectScope}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('heading', { name: 'Delete recurring time block' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /this and future occurrences/i }));

    expect(onSelectScope).toHaveBeenCalledWith('future');
  });

  it('calls onCancel on Cancel button or Escape key', async () => {
    const onSelectScope = jest.fn();
    const onCancel = jest.fn();
    const user = userEvent.setup();

    render(
      <RecurrenceScopeDialog
        action="edit"
        blockTitle="Daily Standup"
        onSelectScope={onSelectScope}
        onCancel={onCancel}
      />
    );

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
