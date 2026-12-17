import { render, screen } from '@testing-library/react';
import CalendarPage from './page';
import { useAuthStore } from '@/stores/auth-store';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  usePathname: () => '/calendar',
}));

jest.mock('@/stores/auth-store');
jest.mock('@/components/calendar/CalendarView', () => ({
  CalendarView: () => <div data-testid="calendar-view-stub">Calendar View</div>,
}));

const mockUseAuthStore = useAuthStore as unknown as jest.Mock;

describe('CalendarPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders CalendarView inside ProtectedRoute when authenticated', () => {
    mockUseAuthStore.mockReturnValue({
      user: { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      status: 'authenticated',
      isLoading: false,
    });

    render(<CalendarPage />);

    expect(screen.getByTestId('calendar-view-stub')).toBeInTheDocument();
  });

  it('renders loading state while checking auth', () => {
    mockUseAuthStore.mockReturnValue({
      user: null,
      status: 'checking',
      isLoading: true,
    });

    render(<CalendarPage />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(screen.queryByTestId('calendar-view-stub')).not.toBeInTheDocument();
  });
});
