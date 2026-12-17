import { render, screen, waitFor } from '@testing-library/react';
import ReviewPage from './page';
import { useAuthStore } from '@/stores/auth-store';
import { useReviewStore } from '@/stores/review-store';

jest.mock('@/stores/auth-store');
jest.mock('@/stores/review-store');

const mockUseAuthStore = useAuthStore as unknown as jest.Mock;
const mockUseReviewStore = useReviewStore as unknown as jest.Mock;

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

describe('ReviewPage', () => {
  const fetchMetrics = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMetrics.mockResolvedValue(undefined);
    mockUseReviewStore.mockReturnValue({
      preset: 'last_7_days',
      startDate: '2026-10-04',
      endDate: '2026-10-10',
      metrics: null,
      isLoading: false,
      error: null,
      setPreset: jest.fn(),
      fetchMetrics,
      reset: jest.fn(),
    });
  });

  it('should render the protected review dashboard and fetch metrics when authenticated', async () => {
    mockUseAuthStore.mockImplementation((selector?: (state: unknown) => unknown) => {
      const state = { user: { id: 'user-1' }, status: 'authenticated', isLoading: false };
      return selector ? selector(state) : state;
    });

    render(<ReviewPage />);

    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMetrics).toHaveBeenCalledWith('user-1');
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('should redirect to / and not fetch when unauthenticated', async () => {
    mockUseAuthStore.mockImplementation((selector?: (state: unknown) => unknown) => {
      const state = { user: null, status: 'anonymous', isLoading: false };
      return selector ? selector(state) : state;
    });

    render(<ReviewPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
    expect(screen.queryByRole('heading', { name: 'Review' })).not.toBeInTheDocument();
  });

  it('should not fetch while auth is still loading', () => {
    mockUseAuthStore.mockImplementation((selector?: (state: unknown) => unknown) => {
      const state = { user: null, status: 'checking', isLoading: true };
      return selector ? selector(state) : state;
    });

    render(<ReviewPage />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(fetchMetrics).not.toHaveBeenCalled();
  });
});
