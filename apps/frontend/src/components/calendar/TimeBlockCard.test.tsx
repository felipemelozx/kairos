import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TimeBlockCard } from './TimeBlockCard';
import { TimeBlock } from '@/lib/time-blocks-api';
import { Project } from '@/lib/projects-api';

const baseBlock: TimeBlock = {
  id: 'block-1',
  userId: 'user-1',
  title: 'Deep Work Session',
  startDateTime: '2026-10-05T09:00:00',
  endDateTime: '2026-10-05T10:30:00',
  projectId: 'project-1',
  seriesId: null,
  isOverride: false,
  createdAt: '2026-10-01T08:00:00Z',
};

const sampleProject: Project = {
  id: 'project-1',
  userId: 'user-1',
  name: 'Kairos Core',
  description: 'Product engineering',
  color: '#0F766E',
  status: 'ACTIVE',
  createdAt: '2026-09-01T08:00:00Z',
};

describe('TimeBlockCard', () => {
  it('renders title, formatted time range, and project badge with color', () => {
    render(<TimeBlockCard block={baseBlock} project={sampleProject} />);

    expect(screen.getByText('Deep Work Session')).toBeInTheDocument();
    expect(screen.getByText('09:00 - 10:30')).toBeInTheDocument();
    expect(screen.getByText('Kairos Core')).toBeInTheDocument();
    expect(screen.getByTestId('block-project-color')).toHaveStyle({
      backgroundColor: '#0F766E',
    });
  });

  it('renders Recurring badge when seriesId is present', () => {
    render(<TimeBlockCard block={{ ...baseBlock, seriesId: 'series-1' }} />);

    expect(screen.getByText('Recurring')).toBeInTheDocument();
    expect(screen.queryByText('Override')).not.toBeInTheDocument();
  });

  it('renders Override badge when isOverride is true', () => {
    render(<TimeBlockCard block={{ ...baseBlock, isOverride: true }} />);

    expect(screen.getByText('Override')).toBeInTheDocument();
  });

  it('renders optional badgeSlot and actionsSlot extension props', () => {
    render(
      <TimeBlockCard
        block={baseBlock}
        badgeSlot={<span>2/4 tasks</span>}
        actionsSlot={<button type="button">Start</button>}
      />
    );

    expect(screen.getByText('2/4 tasks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('calls onClick with the block when clicked', async () => {
    const onClick = jest.fn();
    const user = userEvent.setup();
    render(<TimeBlockCard block={baseBlock} onClick={onClick} />);

    await user.click(screen.getByRole('button', { name: /deep work session/i }));

    expect(onClick).toHaveBeenCalledWith(baseBlock);
  });
});
