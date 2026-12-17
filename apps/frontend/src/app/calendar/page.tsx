'use client';

import { ProtectedRoute } from '@/components/ProtectedRoute';
import { CalendarView } from '@/components/calendar/CalendarView';

export default function CalendarPage() {
  return (
    <ProtectedRoute>
      <CalendarView />
    </ProtectedRoute>
  );
}
