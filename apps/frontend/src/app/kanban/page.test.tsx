import { render, screen, waitFor } from '@testing-library/react';
import KanbanPage from './page';
import { useAuthStore } from '@/stores/auth-store';
import { useKanbanStore } from '@/stores/kanban-store';
import { useProjectsStore } from '@/stores/projects-store';

jest.mock('@/stores/auth-store');
jest.mock('@/stores/kanban-store');
jest.mock('@/stores/projects-store');

const mockUseAuthStore = useAuthStore as unknown as jest.Mock;
const mockUseKanbanStore = useKanbanStore as unknown as jest.Mock;
const mockUseProjectsStore = useProjectsStore as unknown as jest.Mock;

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

describe('KanbanPage', () => {
  const fetchKanbanItems = jest.fn();
  const fetchProjects = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    fetchKanbanItems.mockResolvedValue(undefined);
    fetchProjects.mockResolvedValue(undefined);

    mockUseKanbanStore.mockReturnValue({
      items: [],
      groupBy: 'status',
      projectFilter: 'ALL',
      horizon: 'week',
      isLoading: false,
      error: null,
      pendingItemIds: {},
      fetchKanbanItems,
      setGroupBy: jest.fn(),
      setProjectFilter: jest.fn(),
      setHorizon: jest.fn(),
      toggleItem: jest.fn(),
      reset: jest.fn(),
    });

    mockUseProjectsStore.mockReturnValue({
      projects: [],
      fetchProjects,
    });
  });

  it('renders the protected Kanban board when authenticated', async () => {
    mockUseAuthStore.mockImplementation((selector?: (state: { user: { id: string } }) => unknown) => {
      const state = { user: { id: 'user-1' }, status: 'authenticated', isLoading: false };
      return selector ? selector(state) : state;
    });

    render(<KanbanPage />);

    expect(screen.getByRole('heading', { name: 'Kanban Board' })).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchKanbanItems).toHaveBeenCalledTimes(1);
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to / and does not render board when unauthenticated', async () => {
    mockUseAuthStore.mockImplementation((selector?: (state: { user: null }) => unknown) => {
      const state = { user: null, status: 'anonymous', isLoading: false };
      return selector ? selector(state) : state;
    });

    render(<KanbanPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
    expect(screen.queryByRole('heading', { name: 'Kanban Board' })).not.toBeInTheDocument();
  });

  it('renders loading indicator while auth status is checking', () => {
    mockUseAuthStore.mockImplementation((selector?: (state: { user: null }) => unknown) => {
      const state = { user: null, status: 'checking', isLoading: true };
      return selector ? selector(state) : state;
    });

    render(<KanbanPage />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
  });
});
