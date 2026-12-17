'use client';

import { ProtectedRoute } from '@/components/ProtectedRoute';
import { KanbanBoard } from '@/components/kanban/KanbanBoard';

export default function KanbanPage() {
  return (
    <ProtectedRoute>
      <KanbanBoard />
    </ProtectedRoute>
  );
}
