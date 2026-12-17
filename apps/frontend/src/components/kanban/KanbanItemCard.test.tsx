import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KanbanChecklistItem } from '@/lib/kanban-api';
import { Project } from '@/lib/projects-api';
import { KanbanItemCard } from './KanbanItemCard';

const baseItem: KanbanChecklistItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Prepare sprint demo slides',
  done: false,
  createdAt: '2026-09-14T08:05:00Z',
  timeBlockTitle: 'Product Planning',
  startDateTime: '2026-09-14T09:00:00Z',
  endDateTime: '2026-09-14T10:30:00Z',
  projectId: 'proj-1',
};

const sampleProject: Project = {
  id: 'proj-1',
  userId: 'user-1',
  name: 'Kairos Core',
  description: 'Main product',
  color: '#0F766E',
  status: 'ACTIVE',
  createdAt: '2026-09-01T10:00:00Z',
};

describe('KanbanItemCard', () => {
  it('renders item title, time block title, formatted schedule, and project badge', () => {
    render(<KanbanItemCard item={baseItem} project={sampleProject} onToggle={jest.fn()} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Prepare sprint demo slides' });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText('Product Planning')).toBeInTheDocument();
    expect(screen.getByText('Kairos Core')).toBeInTheDocument();
    const schedule = screen.getByText(/\|/);
    expect(schedule).toHaveClass('font-mono', 'tabular-nums');
  });

  it('applies line-through styling when item is done', () => {
    render(
      <KanbanItemCard
        item={{ ...baseItem, done: true }}
        project={sampleProject}
        onToggle={jest.fn()}
      />
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Prepare sprint demo slides' });
    expect(checkbox).toBeChecked();
    const label = screen.getByText('Prepare sprint demo slides');
    expect(label).toHaveClass('line-through');
  });

  it('renders Unassigned badge when project is null', () => {
    render(
      <KanbanItemCard
        item={{ ...baseItem, projectId: null }}
        project={null}
        onToggle={jest.fn()}
      />
    );

    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('calls onToggle with timeBlockId and itemId when checkbox is clicked', async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();

    render(<KanbanItemCard item={baseItem} project={sampleProject} onToggle={onToggle} />);

    await user.click(screen.getByRole('checkbox', { name: 'Prepare sprint demo slides' }));

    expect(onToggle).toHaveBeenCalledWith('block-1', 'item-1');
  });

  it('disables the checkbox while pending', () => {
    render(
      <KanbanItemCard
        item={baseItem}
        project={sampleProject}
        isPending={true}
        onToggle={jest.fn()}
      />
    );

    expect(
      screen.getByRole('checkbox', { name: 'Prepare sprint demo slides' })
    ).toBeDisabled();
  });
});
