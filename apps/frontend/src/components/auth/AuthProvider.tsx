'use client';

import { useEffect } from 'react';
import { GlobalTimerBar } from '@/components/execution/GlobalTimerBar';
import { TimerCompletionDialog } from '@/components/execution/TimerCompletionDialog';
import { useAuthStore } from '@/stores/auth-store';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { fetchMe } = useAuthStore();

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  return (
    <>
      {children}
      <GlobalTimerBar />
      <TimerCompletionDialog />
    </>
  );
}