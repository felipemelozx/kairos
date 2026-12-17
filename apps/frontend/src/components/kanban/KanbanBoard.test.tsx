import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KanbanChecklistItem } from '@/lib/kanban-api';
import { Project } from '@/lib/projects-api';
import { useAuthStore } from '@/stores/auth-store';
import { useKanbanStore } from '@/stores/kanban-store';
import { useProjectsStore } from '@/stores/projects-store';
import { KanbanBoard } from './KanbanBoard';

jest.mock('@/stores/kanban-store');
jest.mock('@/stores/projects-store');
jest.mock('@/stores/auth-store');

const mockUseKanbanStore = useKanbanStore as unknown as jest.Mock;
const mockUseProjectsStore = useProjectsStore as unknown as jest.Mock;
const mockUseAuthStore = useAuthStore as unknown as jest.Mock;

const activeProject: Project = {
  id: 'proj-1',
  userId: 'user-1',
  name: 'Deep Work',
  description: 'Focused study',
  color: '#0F766E',
  status: 'ACTIVE',
  createdAt: '2026-09-01T10:00:00Z',
};

const secondProject: Project = {
  id: 'proj-2',
  userId: 'user-1',
  name: 'Client Alpha',
  description: null,
  color: '#1D4ED8',
  status: 'ACTIVE',
  createdAt: '2026-09-02T10:00:00Z',
};

const archivedProject: Project = {
  id: 'proj-3',
  userId: 'user-1',
  name: 'Archived Project',
  description: null,
  color: '#B45309',
  status: 'ARCHIVED',
  createdAt: '2026-09-03T10:00:00Z',
};

const todoItem: KanbanChecklistItem = {
  id: 'item-1',
  timeBlockId: 'block-1',
  title: 'Write unit tests',
  done: false,
  createdAt: '2026-09-14T08:05:00Z',
  timeBlockTitle: 'Engineering Sprint',
  startDateTime: '2026-09-14T09:00:00Z',
  endDateTime: '2026-09-14T11:00:00Z',
  projectId: 'proj-1',
};

const doneItem: KanbanChecklistItem = {
  id: 'item-2',
  timeBlockId: 'block-2',
  title: 'Send invoice',
  done: true,
  createdAt: '2026-09-14T11:05:00Z',
  timeBlockTitle: 'Client Admin',
  startDateTime: '2026-09-14T13:00:00Z',
  endDateTime: '2026-09-14T14:00:00Z',
  projectId: null,
};

describe('KanbanBoard', () => {
  const fetchKanbanItems = jest.fn();
  const setGroupBy = jest.fn();
  const setProjectFilter = jest.fn();
  const setHorizon = jest.fn();
  const toggleItem = jest.fn();
  const fetchProjects = jest.fn();

  const setKanbanStore = (overrides: Record<string, unknown> = {}) => {
    mockUseKanbanStore.mockReturnValue({
      items: [todoItem, doneItem],
      groupBy: 'status',
      projectFilter: 'ALL',
      horizon: 'week',
      isLoading: false,
      error: null,
      pendingItemIds: {},
      fetchKanbanItems,
      setGroupBy,
      setProjectFilter,
      setHorizon,
      toggleItem,
      reset: jest.fn(),
      ...overrides,
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    fetchKanbanItems.mockResolvedValue(undefined);
    fetchProjects.mockResolvedValue(undefined);
    toggleItem.mockResolvedValue(undefined);

    mockUseAuthStore.mockImplementation((selector?: (state: { user: { id: string } }) => unknown) => {
      const state = { user: { id: 'user-1' } };
      return selector ? selector(state) : state;
    });

    mockUseProjectsStore.mockReturnValue({
      projects: [activeProject, secondProject, archivedProject],
      fetchProjects,
    });

    setKanbanStore();
  });

  it('renders navigation links with Kanban active and fetches projects + items on mount', () => {
    render(<KanbanBoard />);

    expect(screen.getByRole('link', { name: 'Calendar' })).toHaveAttribute('href', '/calendar');
    const kanbanLink = screen.getByRole('link', { name: 'Kanban' });
    expect(kanbanLink).toHaveAttribute('href', '/kanban');
    expect(kanbanLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/review');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');

    expect(fetchProjects).toHaveBeenCalledWith('user-1');
    expect(fetchKanbanItems).toHaveBeenCalledTimes(1);
  });

  it('renders To Do and Done columns when grouped by status', () => {
    render(<KanbanBoard />);

    const todoColumn = screen.getByRole('region', { name: 'To Do column' });
    const doneColumn = screen.getByRole('region', { name: 'Done column' });

    expect(within(todoColumn).getByText('Write unit tests')).toBeInTheDocument();
    expect(within(todoColumn).getByLabelText('1 items')).toHaveTextContent('1');

    expect(within(doneColumn).getByText('Send invoice')).toBeInTheDocument();
    expect(within(doneColumn).getByLabelText('1 items')).toHaveTextContent('1');
  });

  it('renders active project columns and Unassigned column when grouped by project', () => {
    setKanbanStore({ groupBy: 'project' });
    render(<KanbanBoard />);

    expect(screen.getByRole('region', { name: 'Deep Work column' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Client Alpha column' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Unassigned column' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Archived Project column' })).not.toBeInTheDocument();

    const deepWorkCol = screen.getByRole('region', { name: 'Deep Work column' });
    expect(within(deepWorkCol).getByText('Write unit tests')).toBeInTheDocument();
  });

  it('handles grouping, horizon, project filter, refresh, and checkbox toggle interactions', async () => {
    const user = userEvent.setup();
    render(<KanbanBoard />);

    await user.click(screen.getByRole('button', { name: 'Group by Project' }));
    expect(setGroupBy).toHaveBeenCalledWith('project');

    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(setHorizon).toHaveBeenCalledWith('today');

    await user.selectOptions(screen.getByLabelText('Filter by project'), 'proj-1');
    expect(setProjectFilter).toHaveBeenCalledWith('proj-1');

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(fetchKanbanItems).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('checkbox', { name: 'Write unit tests' }));
    expect(toggleItem).toHaveBeenCalledWith('block-1', 'item-1');
  });

  it('filters visible items by selected projectFilter', () => {
    setKanbanStore({ projectFilter: 'proj-1' });
    render(<KanbanBoard />);

    expect(screen.getByText('Write unit tests')).toBeInTheDocument();
    expect(screen.queryByText('Send invoice')).not.toBeInTheDocument();
  });

  it('renders loading state', () => {
    setKanbanStore({ isLoading: true, items: [] });
    render(<KanbanBoard />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading Kanban board...');
  });

  it('renders error state with working Retry button', async () => {
    const user = userEvent.setup();
    setKanbanStore({ items: [], error: 'Failed to load items' });
    render(<KanbanBoard />);

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load items');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(fetchKanbanItems).toHaveBeenCalledTimes(2);
  });

  it('renders empty state when no items match', () => {
    setKanbanStore({ items: [] });
    render(<KanbanBoard />);

    expect(screen.getByRole('heading', { name: 'No checklist items found' })).toBeInTheDocument();
  });
});
