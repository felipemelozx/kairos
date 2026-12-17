import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { workSessionsApi, WorkSession } from '@/lib/work-sessions-api';
import { useTimerStore } from '@/stores/timer-store';
import { TimerCompletionDialog } from './TimerCompletionDialog';

jest.mock('@/lib/work-sessions-api');

const mockWorkSessionsApi = workSessionsApi as jest.Mocked<typeof workSessionsApi>;

const savedSession: WorkSession = {
  id: 'session-1',
  userId: 'user-1',
  startedAt: '2026-10-05T09:15:00.000Z',
  endedAt: '2026-10-05T10:00:00.000Z',
  durationMinutes: 45,
  projectId: 'project-1',
  timeBlockId: 'block-1',
  notes: 'Shipped tests',
  createdAt: '2026-10-05T10:00:01.000Z',
};

describe('TimerCompletionDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    useTimerStore.getState().reset();
  });

  it('renders nothing when completedPrompt is null', () => {
    const { container } = render(<TimerCompletionDialog />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders auto-stop badge, duration summary, and overtime presets', () => {
    useTimerStore.setState({
      completedPrompt: {
        timeBlockId: 'block-1',
        title: 'API Integration',
        projectId: 'project-1',
        startedAt: '2026-10-05T09:15:00.000Z',
        endedAt: '2026-10-05T10:00:00.000Z',
        autoStopped: true,
      },
    });

    render(<TimerCompletionDialog />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Auto-stopped at block end')).toBeInTheDocument();
    expect(screen.getByText('API Integration')).toBeInTheDocument();
    expect(screen.getByText('45 min')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+15m' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+30m' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+45m' })).toBeInTheDocument();
  });

  it('submits notes and selected overtime preset as block session plus orphan overtime log', async () => {
    const user = userEvent.setup();
    mockWorkSessionsApi.logSession.mockResolvedValue(savedSession);

    useTimerStore.setState({
      completedPrompt: {
        timeBlockId: 'block-1',
        title: 'API Integration',
        projectId: 'project-1',
        startedAt: '2026-10-05T09:15:00.000Z',
        endedAt: '2026-10-05T10:00:00.000Z',
        autoStopped: true,
      },
    });

    render(<TimerCompletionDialog />);

    await user.type(screen.getByLabelText('Session notes (optional)'), 'Shipped tests');
    await user.click(screen.getByRole('button', { name: '+30m' }));
    expect(screen.getByText(/Orphan log queued: \+30 min/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save Work Session' }));

    await waitFor(() => {
      expect(mockWorkSessionsApi.logSession).toHaveBeenCalledTimes(2);
    });

    expect(mockWorkSessionsApi.logSession).toHaveBeenNthCalledWith(1, {
      startedAt: '2026-10-05T09:15:00.000Z',
      endedAt: '2026-10-05T10:00:00.000Z',
      projectId: 'project-1',
      timeBlockId: 'block-1',
      notes: 'Shipped tests',
    });
    expect(mockWorkSessionsApi.logSession).toHaveBeenNthCalledWith(2, {
      startedAt: '2026-10-05T10:00:00.000Z',
      endedAt: '2026-10-05T10:30:00.000Z',
      durationMinutes: 30,
      projectId: 'project-1',
      timeBlockId: null,
      notes: 'Overtime: Shipped tests',
    });
    expect(useTimerStore.getState().completedPrompt).toBeNull();
  });

  it('supports custom overtime minutes input', async () => {
    const user = userEvent.setup();
    mockWorkSessionsApi.logSession.mockResolvedValue(savedSession);

    useTimerStore.setState({
      completedPrompt: {
        timeBlockId: 'block-1',
        title: 'API Integration',
        projectId: 'project-1',
        startedAt: '2026-10-05T10:00:00.000Z',
        endedAt: '2026-10-05T10:00:00.000Z',
        autoStopped: true,
      },
    });

    render(<TimerCompletionDialog />);

    await user.type(screen.getByLabelText('Custom overtime (minutes)'), '20');
    await user.click(screen.getByRole('button', { name: 'Save Work Session' }));

    await waitFor(() => {
      expect(mockWorkSessionsApi.logSession).toHaveBeenCalledWith({
        startedAt: '2026-10-05T10:00:00.000Z',
        endedAt: '2026-10-05T10:20:00.000Z',
        durationMinutes: 20,
        projectId: 'project-1',
        timeBlockId: null,
        notes: 'Overtime session',
      });
    });
  });

  it('discards the prompt when Discard is clicked', async () => {
    const user = userEvent.setup();
    useTimerStore.setState({
      completedPrompt: {
        timeBlockId: 'block-1',
        title: 'API Integration',
        projectId: 'project-1',
        startedAt: '2026-10-05T09:15:00.000Z',
        endedAt: '2026-10-05T09:45:00.000Z',
        autoStopped: false,
      },
    });

    render(<TimerCompletionDialog />);
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(useTimerStore.getState().completedPrompt).toBeNull();
    expect(mockWorkSessionsApi.logSession).not.toHaveBeenCalled();
  });

  it('displays error message and keeps dialog open on API failure', async () => {
    const user = userEvent.setup();
    mockWorkSessionsApi.logSession.mockRejectedValueOnce(new Error('Server unavailable'));

    useTimerStore.setState({
      completedPrompt: {
        timeBlockId: 'block-1',
        title: 'API Integration',
        projectId: 'project-1',
        startedAt: '2026-10-05T09:15:00.000Z',
        endedAt: '2026-10-05T09:45:00.000Z',
        autoStopped: false,
      },
    });

    render(<TimerCompletionDialog />);
    await user.click(screen.getByRole('button', { name: 'Save Work Session' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Server unavailable');
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
