import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TimeBlock } from '@/lib/time-blocks-api';
import { useTimerStore } from '@/stores/timer-store';
import { GlobalTimerBar } from './GlobalTimerBar';

const sampleBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Architecture Deep Dive',
  startDateTime: '2026-10-05T09:00:00.000Z',
  endDateTime: '2026-10-05T10:30:00.000Z',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-05T08:00:00.000Z',
};

describe('GlobalTimerBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    useTimerStore.getState().reset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders nothing when no timer is active', () => {
    const { container } = render(<GlobalTimerBar />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders active timer details, progress bar, and formatted elapsed time', () => {
    jest.useFakeTimers();
    jest.setSystemTime(Date.parse('2026-10-05T10:01:05.000Z'));

    useTimerStore.setState({
      activeTimer: {
        timeBlockId: 'block-1',
        title: 'Architecture Deep Dive',
        projectId: 'project-1',
        blockStartDateTime: '2026-10-05T09:00:00.000Z',
        blockEndDateTime: '2026-10-05T10:30:00.000Z',
        startedAt: '2026-10-05T09:00:00.000Z',
      },
      elapsedSeconds: 3665,
    });

    render(<GlobalTimerBar />);

    const region = screen.getByRole('region', { name: 'Active timer' });
    expect(region).toBeInTheDocument();
    expect(screen.getByText('Architecture Deep Dive')).toBeInTheDocument();
    expect(screen.getByTestId('timer-elapsed')).toHaveTextContent('01:01:05');
    expect(screen.getByRole('progressbar', { name: 'Time block progress' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop & Log' })).toBeInTheDocument();
  });

  it('ticks every second and auto-stops when blockEndDateTime is reached', () => {
    jest.useFakeTimers();
    const startMs = Date.parse('2026-10-05T09:59:58.000Z');
    jest.setSystemTime(startMs);

    useTimerStore.getState().startTimer(
      {
        ...sampleBlock,
        endDateTime: '2026-10-05T10:00:00.000Z',
      },
      startMs
    );

    render(<GlobalTimerBar />);
    expect(screen.getByTestId('timer-elapsed')).toHaveTextContent('00:00');

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('timer-elapsed')).toHaveTextContent('00:01');

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole('region', { name: 'Active timer' })).not.toBeInTheDocument();
    expect(useTimerStore.getState().completedPrompt?.autoStopped).toBe(true);
  });

  it('calls stopTimerManually when Stop & Log is clicked', async () => {
    const user = userEvent.setup();
    const futureBlock: TimeBlock = {
      ...sampleBlock,
      startDateTime: '2099-10-05T09:00:00.000Z',
      endDateTime: '2099-10-05T10:30:00.000Z',
    };
    const startMs = Date.parse('2099-10-05T09:00:00.000Z');
    useTimerStore.getState().startTimer(futureBlock, startMs);

    render(<GlobalTimerBar />);
    await user.click(screen.getByRole('button', { name: 'Stop & Log' }));

    expect(useTimerStore.getState().activeTimer).toBeNull();
    expect(useTimerStore.getState().completedPrompt).toMatchObject({
      timeBlockId: 'block-1',
      autoStopped: false,
    });
  });

  it('hydrates active timer from sessionStorage on mount', () => {
    jest.useFakeTimers();
    jest.setSystemTime(Date.parse('2026-10-05T09:05:00.000Z'));

    window.sessionStorage.setItem(
      'kairos.activeTimer',
      JSON.stringify({
        timeBlockId: 'block-1',
        title: 'Persisted Block',
        projectId: 'project-1',
        blockStartDateTime: '2026-10-05T09:00:00.000Z',
        blockEndDateTime: '2026-10-05T10:00:00.000Z',
        startedAt: '2026-10-05T09:00:00.000Z',
      })
    );

    render(<GlobalTimerBar />);

    expect(screen.getByText('Persisted Block')).toBeInTheDocument();
    expect(screen.getByTestId('timer-elapsed')).toHaveTextContent('05:00');
  });
});
