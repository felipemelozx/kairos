'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/calendar', label: 'Calendar' },
  { href: '/kanban', label: 'Kanban' },
  { href: '/review', label: 'Review' },
  { href: '/projects', label: 'Projects' },
];

export function AppHeader() {
  const pathname = usePathname() ?? '';
  const { user, logout } = useAuthStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
    } catch {
      setLogoutError('Could not log out. Please try again.');
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="px-4 pt-4 sm:px-6">
      <header className="mx-auto w-full max-w-[1200px] rounded-2xl border-2 border-brand-dark bg-white shadow-nb-md">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/calendar"
              className="font-display text-title font-bold uppercase tracking-tight text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet rounded-md"
            >
              Kairos
            </Link>
            <nav aria-label="Primary" className="flex flex-wrap items-center gap-2">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={
                      isActive
                        ? 'rounded-xl border-2 border-brand-dark bg-brand-peach px-3 py-1.5 text-sm font-bold text-ink shadow-nb-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                        : 'rounded-xl border-2 border-transparent px-3 py-1.5 text-sm font-medium text-ink-secondary transition-colors hover:border-brand-dark hover:bg-brand-light hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-violet'
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {user?.name ? (
              <span className="text-sm font-medium text-ink">{user.name}</span>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="btn-nb-secondary min-h-[40px] px-3 py-1.5 text-sm"
            >
              {isLoggingOut ? 'Logging out...' : 'Logout'}
            </button>
          </div>
        </div>
        {logoutError ? (
          <p role="alert" className="px-6 pb-3 text-sm text-danger">
            {logoutError}
          </p>
        ) : null}
      </header>
    </div>
  );
}
