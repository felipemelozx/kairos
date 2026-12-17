import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TimeBlockModal } from './TimeBlockModal';
import { ChecklistList } from '@/components/checklist/ChecklistList';
import { useCalendarStore } from '@/stores/calendar-store';
import { useChecklistStore } from '@/stores/checklist-store';
import { Project } from '@/lib/projects-api';
import { TimeBlock, TimeBlockSeries } from '@/lib/time-blocks-api';

jest.mock('@/stores/calendar-store');
jest.mock('@/stores/checklist-store');

const mockUseCalendarStore = useCalendarStore as unknown as jest.Mock;
const mockUseChecklistStore = useChecklistStore as unknown as jest.Mock;

const sampleProject: Project = {
  id: 'project-1',
  userId: 'user-1',
  name: 'Deep Focus',
  description: null,
  color: '#0F766E',
  status: 'ACTIVE',
  createdAt: '2026-09-01T00:00:00Z',
};

const singleBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Architecture Review',
  startDateTime: '2026-10-05T09:00:00',
  endDateTime: '2026-10-05T10:00:00',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-01T00:00:00Z',
};

const sampleSeries: TimeBlockSeries = {
  id: 'series-1',
  userId: 'user-1',
  title: 'Daily Standup',
  projectId: 'project-1',
  startDate: '2026-10-01',
  endDate: null,
  pattern: {
    type: 'DAILY',
    time: '09:00',
    durationMinutes: 30,
  },
  createdAt: '2026-10-01T00:00:00Z',
};

const recurringBlock: TimeBlock = {
  ...singleBlock,
  id: 'block-2',
  title: 'Daily Standup',
  startDateTime: '2026-10-05T09:00:00',
  endDateTime: '2026-10-05T09:30:00',
  seriesId: 'series-1',
};

describe('TimeBlockModal', () => {
  const createSingleBlock = jest.fn();
  const createRecurringSeries = jest.fn();
  const updateOccurrenceOnly = jest.fn();
  const deleteOccurrenceOnly = jest.fn();
  const updateThisAndFuture = jest.fn();
  const deleteThisAndFuture = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    createSingleBlock.mockResolvedValue(singleBlock);
    createRecurringSeries.mockResolvedValue(sampleSeries);
    updateOccurrenceOnly.mockResolvedValue(singleBlock);
    deleteOccurrenceOnly.mockResolvedValue(undefined);
    updateThisAndFuture.mockResolvedValue(sampleSeries);
    deleteThisAndFuture.mockResolvedValue(undefined);

    mockUseCalendarStore.mockReturnValue({
      isSubmitting: false,
      createSingleBlock,
      createRecurringSeries,
      updateOccurrenceOnly,
      deleteOccurrenceOnly,
      updateThisAndFuture,
      deleteThisAndFuture,
    });
  });

  it('validates that endDateTime is after startDateTime', async () => {
    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="create"
        projects={[sampleProject]}
        defaultDate="2026-10-05"
        onClose={jest.fn()}
      />
    );

    await user.type(screen.getByLabelText('Title'), 'Invalid Range');
    fireEvent.change(screen.getByLabelText('Start'), {
      target: { value: '2026-10-05T11:00' },
    });
    fireEvent.change(screen.getByLabelText('End'), {
      target: { value: '2026-10-05T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Create time block' }));

    expect(
      screen.getByText('End date and time must be after start date and time.')
    ).toBeInTheDocument();
    expect(createSingleBlock).not.toHaveBeenCalled();
  });

  it('creates a single block when recurrence is None', async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="create"
        projects={[sampleProject]}
        defaultDate="2026-10-05"
        onClose={onClose}
      />
    );

    await user.type(screen.getByLabelText('Title'), 'Deep Work');
    await user.selectOptions(screen.getByLabelText('Project'), 'project-1');
    await user.click(screen.getByRole('button', { name: 'Create time block' }));

    await waitFor(() => {
      expect(createSingleBlock).toHaveBeenCalledWith({
        title: 'Deep Work',
        startDateTime: new Date('2026-10-05T09:00').toISOString(),
        endDateTime: new Date('2026-10-05T10:00').toISOString(),
        projectId: 'project-1',
      });
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('creates a recurring weekly series when WEEKLY_WEEKDAYS is selected', async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="create"
        projects={[sampleProject]}
        defaultDate="2026-10-05"
        onClose={onClose}
      />
    );

    await user.type(screen.getByLabelText('Title'), 'English Class');
    await user.selectOptions(screen.getByLabelText('Recurrence'), 'WEEKLY_WEEKDAYS');
    await user.click(screen.getByLabelText('Wed'));
    await user.click(screen.getByRole('button', { name: 'Create time block' }));

    await waitFor(() => {
      expect(createRecurringSeries).toHaveBeenCalledWith({
        title: 'English Class',
        projectId: null,
        startDate: '2026-10-05',
        endDate: null,
        pattern: {
          type: 'WEEKLY_WEEKDAYS',
          weekdays: [1, 3],
          time: '09:00',
          durationMinutes: 60,
        },
      });
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('opens RecurrenceScopeDialog when editing a recurring block and supports single override', async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="edit"
        block={recurringBlock}
        seriesItem={sampleSeries}
        projects={[sampleProject]}
        onClose={onClose}
      />
    );

    const titleInput = screen.getByLabelText('Title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Override Standup');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('heading', { name: 'Edit recurring time block' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /this occurrence only/i }));

    await waitFor(() => {
      expect(updateOccurrenceOnly).toHaveBeenCalledWith(
        'block-2',
        expect.objectContaining({ title: 'Override Standup' })
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('opens RecurrenceScopeDialog when deleting a recurring block and supports this and future', async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="edit"
        block={recurringBlock}
        seriesItem={sampleSeries}
        projects={[sampleProject]}
        onClose={onClose}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('heading', { name: 'Delete recurring time block' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /this and future occurrences/i }));

    await waitFor(() => {
      expect(deleteThisAndFuture).toHaveBeenCalledWith(recurringBlock, sampleSeries);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('renders optional checklistSlot and timerActionSlot in edit mode', () => {
    render(
      <TimeBlockModal
        isOpen
        mode="edit"
        block={singleBlock}
        projects={[sampleProject]}
        onClose={jest.fn()}
        checklistSlot={<div>Checklist Items Placeholder</div>}
        timerActionSlot={<button type="button">Start Timer</button>}
      />
    );

    expect(screen.getByText('Checklist Items Placeholder')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Timer' })).toBeInTheDocument();
  });

  it('adds checklist item via Enter inside checklistSlot without submitting or closing TimeBlockModal', async () => {
    const onClose = jest.fn();
    const addItem = jest.fn().mockResolvedValue({
      id: 'item-1',
      timeBlockId: 'block-1',
      title: 'Follow up',
      done: false,
      createdAt: '2026-10-05T09:00:00Z',
    });
    mockUseChecklistStore.mockReturnValue({
      itemsByBlock: { 'block-1': [] },
      loadingByBlock: { 'block-1': false },
      errorByBlock: { 'block-1': null },
      recentlyDeleted: null,
      fetchItems: jest.fn().mockResolvedValue(undefined),
      addItem,
      toggleItem: jest.fn(),
      deleteItem: jest.fn(),
      undoDelete: jest.fn(),
      dismissUndo: jest.fn(),
    });

    const user = userEvent.setup();
    render(
      <TimeBlockModal
        isOpen
        mode="edit"
        block={singleBlock}
        projects={[sampleProject]}
        onClose={onClose}
        checklistSlot={<ChecklistList timeBlockId={singleBlock.id} />}
      />
    );

    const checklistInput = screen.getByLabelText('New checklist item');
    await user.type(checklistInput, 'Follow up{Enter}');

    expect(addItem).toHaveBeenCalledWith('block-1', 'Follow up');
    expect(updateOccurrenceOnly).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
