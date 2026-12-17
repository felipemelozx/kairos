import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';
import { CalendarView } from './CalendarView';
import { useAuthStore } from '@/stores/auth-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { useProjectsStore } from '@/stores/projects-store';
import { useTimerStore } from '@/stores/timer-store';
import { TimeBlock } from '@/lib/time-blocks-api';
import { Project } from '@/lib/projects-api';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));
jest.mock('@/stores/auth-store');
jest.mock('@/stores/calendar-store');
jest.mock('@/stores/projects-store');

const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>;
const mockUseAuthStore = useAuthStore as unknown as jest.Mock;
const mockUseCalendarStore = useCalendarStore as unknown as jest.Mock;
const mockUseProjectsStore = useProjectsStore as unknown as jest.Mock;

const sampleProject: Project = {
  id: 'project-1',
  userId: 'user-1',
  name: 'Kairos Core',
  description: null,
  color: '#0F766E',
  status: 'ACTIVE',
  createdAt: '2026-09-01T00:00:00Z',
};

const sampleBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Sprint Planning',
  startDateTime: '2026-10-05T09:00:00',
  endDateTime: '2026-10-05T10:30:00',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-01T00:00:00Z',
};

describe('CalendarView', () => {
  const setViewMode = jest.fn();
  const setSelectedDate = jest.fn();
  const navigatePrevious = jest.fn();
  const navigateNext = jest.fn();
  const navigateToday = jest.fn();
  const fetchRange = jest.fn().mockResolvedValue(undefined);
  const fetchSeries = jest.fn().mockResolvedValue(undefined);
  const fetchProjects = jest.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    useTimerStore.getState().reset();
    mockUsePathname.mockReturnValue('/calendar');
    mockUseAuthStore.mockImplementation((selector?: (state: { user: { id: string; name: string }; logout: jest.Mock }) => unknown) => {
      const state = {
        user: { id: 'user-1', name: 'Ada Lovelace' },
        logout: jest.fn(),
      };
      return selector ? selector(state) : state;
    });
    mockUseProjectsStore.mockReturnValue({
      projects: [sampleProject],
      fetchProjects,
    });
    mockUseCalendarStore.mockReturnValue({
      viewMode: 'week',
      selectedDate: '2026-10-05',
      blocks: [sampleBlock],
      series: [],
      isLoading: false,
      isSubmitting: false,
      error: null,
      setViewMode,
      setSelectedDate,
      navigatePrevious,
      navigateNext,
      navigateToday,
      fetchRange,
      fetchSeries,
      createSingleBlock: jest.fn(),
      createRecurringSeries: jest.fn(),
      updateOccurrenceOnly: jest.fn(),
      deleteOccurrenceOnly: jest.fn(),
      updateThisAndFuture: jest.fn(),
      deleteThisAndFuture: jest.fn(),
    });
  });

  it('fetches projects, series, and visible range on mount and renders week view', () => {
    render(<CalendarView />);

    expect(fetchProjects).toHaveBeenCalledWith('user-1');
    expect(fetchSeries).toHaveBeenCalled();
    expect(fetchRange).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument();
    expect(screen.getByText('Sprint Planning')).toBeInTheDocument();
    expect(screen.getByText('Kairos Core')).toBeInTheDocument();
  });

  it('switches between Today, Week, and Month views', async () => {
    const user = userEvent.setup();
    render(<CalendarView />);

    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(setViewMode).toHaveBeenCalledWith('today');

    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(setViewMode).toHaveBeenCalledWith('month');
  });

  it('triggers date navigation actions', async () => {
    const user = userEvent.setup();
    render(<CalendarView />);

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(navigatePrevious).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(navigateNext).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Jump to today' }));
    expect(navigateToday).toHaveBeenCalled();
  });

  it('renders Today view empty state when no blocks match selectedDate', () => {
    mockUseCalendarStore.mockReturnValue({
      ...mockUseCalendarStore(),
      viewMode: 'today',
      selectedDate: '2026-10-06',
      blocks: [sampleBlock],
    });
    render(<CalendarView />);

    expect(screen.getByText('No time blocks for this day')).toBeInTheDocument();
  });

  it('renders Month view grid', () => {
    mockUseCalendarStore.mockReturnValue({
      ...mockUseCalendarStore(),
      viewMode: 'month',
      selectedDate: '2026-10-05',
      blocks: [sampleBlock],
    });
    render(<CalendarView />);

    expect(screen.getByTestId('month-day-2026-10-05')).toBeInTheDocument();
    expect(screen.getByText('Sprint Planning')).toBeInTheDocument();
  });

  it('opens New Time Block modal and Edit Time Block modal', async () => {
    const user = userEvent.setup();
    render(<CalendarView />);

    await user.click(screen.getByRole('button', { name: 'New Time Block' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'New Time Block' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /sprint planning/i }));
    expect(screen.getByRole('heading', { name: 'Edit Time Block' })).toBeInTheDocument();
  });

  it('starts timer from TimeBlockCard Start button without opening edit modal and shows Running', async () => {
    const user = userEvent.setup();
    const futureBlock: TimeBlock = {
      ...sampleBlock,
      startDateTime: '2099-10-05T09:00:00.000Z',
      endDateTime: '2099-10-05T10:30:00.000Z',
    };
    mockUseCalendarStore.mockReturnValue({
      ...mockUseCalendarStore(),
      viewMode: 'today',
      selectedDate: '2099-10-05',
      blocks: [futureBlock],
    });

    render(<CalendarView />);

    await user.click(screen.getByRole('button', { name: 'Start' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Running' })).toBeDisabled();
    expect(useTimerStore.getState().activeTimer?.timeBlockId).toBe(futureBlock.id);
  });

  it('renders Start button inside Edit Time Block modal without submitting the form', async () => {
    const user = userEvent.setup();
    const futureBlock: TimeBlock = {
      ...sampleBlock,
      startDateTime: '2099-10-05T09:00:00.000Z',
      endDateTime: '2099-10-05T10:30:00.000Z',
    };
    const updateOccurrenceOnly = jest.fn();
    mockUseCalendarStore.mockReturnValue({
      ...mockUseCalendarStore(),
      viewMode: 'today',
      selectedDate: '2099-10-05',
      blocks: [futureBlock],
      updateOccurrenceOnly,
    });

    render(<CalendarView />);

    await user.click(screen.getByRole('button', { name: /sprint planning/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const modalButtons = screen.getAllByRole('button', { name: 'Start' });
    await user.click(modalButtons[modalButtons.length - 1]);

    expect(updateOccurrenceOnly).not.toHaveBeenCalled();
    expect(useTimerStore.getState().activeTimer?.timeBlockId).toBe(futureBlock.id);
    expect(screen.getAllByRole('button', { name: 'Running' }).length).toBeGreaterThanOrEqual(1);
  });
});
