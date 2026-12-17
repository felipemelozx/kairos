import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';
import { AppHeader } from './AppHeader';
import { useAuthStore } from '@/stores/auth-store';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));

jest.mock('@/stores/auth-store');

const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>;
const mockUseAuthStore = useAuthStore as unknown as jest.Mock;

describe('AppHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePathname.mockReturnValue('/calendar');
    mockUseAuthStore.mockReturnValue({
      user: {
        id: 'user-1',
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        provider: 'LOCAL',
        active: true,
        createdAt: '2026-01-01T00:00:00Z',
        avatarUrl: null,
      },
      logout: jest.fn().mockResolvedValue(undefined),
    });
  });

  it('renders navigation links for Calendar, Kanban, Review, and Projects', () => {
    render(<AppHeader />);

    expect(screen.getByRole('link', { name: 'Calendar' })).toHaveAttribute('href', '/calendar');
    expect(screen.getByRole('link', { name: 'Kanban' })).toHaveAttribute('href', '/kanban');
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/review');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
  });

  it('highlights the active route with aria-current="page"', () => {
    mockUsePathname.mockReturnValue('/projects');
    render(<AppHeader />);

    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Calendar' })).not.toHaveAttribute('aria-current');
  });

  it('displays the authenticated user name', () => {
    render(<AppHeader />);

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('calls logout when clicking the logout button', async () => {
    const logoutMock = jest.fn().mockResolvedValue(undefined);
    mockUseAuthStore.mockReturnValue({
      user: {
        id: 'user-1',
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        provider: 'LOCAL',
        active: true,
        createdAt: '2026-01-01T00:00:00Z',
        avatarUrl: null,
      },
      logout: logoutMock,
    });
    const user = userEvent.setup();
    render(<AppHeader />);

    await user.click(screen.getByRole('button', { name: /logout/i }));

    expect(logoutMock).toHaveBeenCalledTimes(1);
  });

  it('shows an error alert if logout fails', async () => {
    const logoutMock = jest.fn().mockRejectedValue(new Error('Network error'));
    mockUseAuthStore.mockReturnValue({
      user: {
        id: 'user-1',
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        provider: 'LOCAL',
        active: true,
        createdAt: '2026-01-01T00:00:00Z',
        avatarUrl: null,
      },
      logout: logoutMock,
    });
    const user = userEvent.setup();
    render(<AppHeader />);

    await user.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/could not log out/i);
    });
  });
});
