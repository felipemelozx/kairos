import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewDashboard } from './ReviewDashboard';
import { ReviewMetricsResponse } from '@/lib/review-api';
import { useAuthStore } from '@/stores/auth-store';
import { useReviewStore } from '@/stores/review-store';

jest.mock('@/stores/auth-store');
jest.mock('@/stores/review-store');

const mockUseAuthStore = useAuthStore as unknown as jest.Mock;
const mockUseReviewStore = useReviewStore as unknown as jest.Mock;

const sampleMetrics: ReviewMetricsResponse = {
  startDate: '2026-10-04',
  endDate: '2026-10-10',
  totalPlannedMinutes: 300,
  totalExecutedMinutes: 360,
  totalDeltaMinutes: 60,
  totalPlannedHours: 5.0,
  totalExecutedHours: 6.0,
  totalDeltaHours: 1.0,
  activeDays: 4,
  currentStreakDays: 3,
  longestStreakDays: 7,
  dailyBreakdown: [
    {
      date: '2026-10-09',
      plannedMinutes: 180,
      executedMinutes: 120,
      deltaMinutes: -60,
      plannedHours: 3.0,
      executedHours: 2.0,
      deltaHours: -1.0,
      activeDay: true,
    },
    {
      date: '2026-10-10',
      plannedMinutes: 120,
      executedMinutes: 240,
      deltaMinutes: 120,
      plannedHours: 2.0,
      executedHours: 4.0,
      deltaHours: 2.0,
      activeDay: true,
    },
  ],
  projectBreakdown: [
    {
      projectId: 'proj-1',
      projectName: 'Core Platform',
      projectColor: '#0F766E',
      plannedMinutes: 240,
      executedMinutes: 300,
      deltaMinutes: 60,
      plannedHours: 4.0,
      executedHours: 5.0,
      deltaHours: 1.0,
    },
    {
      projectId: null,
      projectName: 'Unassigned',
      projectColor: '#A1A1AA',
      plannedMinutes: 60,
      executedMinutes: 60,
      deltaMinutes: 0,
      plannedHours: 1.0,
      executedHours: 1.0,
      deltaHours: 0.0,
    },
  ],
};

describe('ReviewDashboard', () => {
  const setPreset = jest.fn();
  const fetchMetrics = jest.fn();

  const setStore = (overrides: Record<string, unknown> = {}) => {
    mockUseReviewStore.mockReturnValue({
      preset: 'last_7_days',
      startDate: '2026-10-04',
      endDate: '2026-10-10',
      metrics: null,
      isLoading: false,
      error: null,
      setPreset,
      fetchMetrics,
      reset: jest.fn(),
      ...overrides,
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMetrics.mockResolvedValue(undefined);
    mockUseAuthStore.mockImplementation((selector?: (state: { user: { id: string } }) => unknown) => {
      const state = { user: { id: 'user-1' } };
      return selector ? selector(state) : state;
    });
    setStore();
  });

  it('should render top navigation links with Review highlighted as current page', () => {
    setStore({ metrics: sampleMetrics });
    render(<ReviewDashboard />);

    const calendarLink = screen.getByRole('link', { name: 'Calendar' });
    const kanbanLink = screen.getByRole('link', { name: 'Kanban' });
    const reviewLink = screen.getByRole('link', { name: 'Review' });
    const projectsLink = screen.getByRole('link', { name: 'Projects' });

    expect(calendarLink).toHaveAttribute('href', '/calendar');
    expect(kanbanLink).toHaveAttribute('href', '/kanban');
    expect(reviewLink).toHaveAttribute('href', '/review');
    expect(reviewLink).toHaveAttribute('aria-current', 'page');
    expect(projectsLink).toHaveAttribute('href', '/projects');
  });

  it('should fetch metrics on mount and support preset filter switching', async () => {
    const user = userEvent.setup();
    setStore({ metrics: sampleMetrics });
    render(<ReviewDashboard />);

    expect(fetchMetrics).toHaveBeenCalledWith('user-1');

    const last7Button = screen.getByRole('button', { name: 'Last 7 Days' });
    const todayButton = screen.getByRole('button', { name: 'Today' });
    expect(last7Button).toHaveAttribute('aria-pressed', 'true');
    expect(todayButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(todayButton);
    expect(setPreset).toHaveBeenCalledWith('today');

    await user.click(screen.getByRole('button', { name: 'This Week' }));
    expect(setPreset).toHaveBeenCalledWith('this_week');

    await user.click(screen.getByRole('button', { name: 'This Month' }));
    expect(setPreset).toHaveBeenCalledWith('this_month');
  });

  it('should render loading status', () => {
    setStore({ isLoading: true, metrics: sampleMetrics });
    render(<ReviewDashboard />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading review metrics...');
    expect(screen.queryByText('Core Platform')).not.toBeInTheDocument();
  });

  it('should render error alert with working Retry button', async () => {
    const user = userEvent.setup();
    setStore({ error: 'Metrics service unavailable' });
    render(<ReviewDashboard />);

    expect(screen.getByRole('alert')).toHaveTextContent('Metrics service unavailable');
    expect(fetchMetrics).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(fetchMetrics).toHaveBeenCalledTimes(2);
  });

  it('should render empty state when there is no planned or executed activity', () => {
    setStore({
      metrics: {
        ...sampleMetrics,
        totalPlannedMinutes: 0,
        totalExecutedMinutes: 0,
        totalDeltaMinutes: 0,
        totalPlannedHours: 0,
        totalExecutedHours: 0,
        totalDeltaHours: 0,
        activeDays: 0,
        currentStreakDays: 0,
        longestStreakDays: 0,
        dailyBreakdown: [
          {
            date: '2026-10-10',
            plannedMinutes: 0,
            executedMinutes: 0,
            deltaMinutes: 0,
            plannedHours: 0,
            executedHours: 0,
            deltaHours: 0,
            activeDay: false,
          },
        ],
        projectBreakdown: [],
      },
    });
    render(<ReviewDashboard />);

    expect(screen.getByRole('heading', { name: 'No activity in this range' })).toBeInTheDocument();
  });

  it('should render stat cards, daily comparative chart, and project breakdown', () => {
    setStore({ metrics: sampleMetrics });
    render(<ReviewDashboard />);

    const summary = within(screen.getByLabelText('Summary metrics'));
    expect(summary.getByText('5.00h')).toBeInTheDocument();
    expect(summary.getByText('6.00h')).toBeInTheDocument();
    expect(summary.getByText('+1.00h')).toBeInTheDocument();
    expect(summary.getByText('Ahead')).toBeInTheDocument();
    expect(summary.getByText('3 days')).toBeInTheDocument();
    expect(summary.getByText('4 active days · Longest: 7d')).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Daily Planned vs Executed' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Planned on 2026-10-09: 03h 00m' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Executed on 2026-10-10: 04h 00m' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Project Breakdown' })).toBeInTheDocument();
    expect(screen.getByText('Core Platform')).toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getByText('0.00h')).toBeInTheDocument();
  });

  it('should render negative signed delta correctly', () => {
    setStore({
      metrics: {
        ...sampleMetrics,
        totalPlannedMinutes: 180,
        totalExecutedMinutes: 120,
        totalDeltaMinutes: -60,
        totalPlannedHours: 3.0,
        totalExecutedHours: 2.0,
        totalDeltaHours: -1.0,
      },
    });
    render(<ReviewDashboard />);

    expect(screen.getByText('-1.00h')).toBeInTheDocument();
    expect(screen.getByText('-01h 00m')).toBeInTheDocument();
    expect(screen.getByText('Behind')).toBeInTheDocument();
  });
});
