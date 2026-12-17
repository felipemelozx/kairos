'use client';

import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ReviewDashboard } from '@/components/review/ReviewDashboard';

export default function ReviewPage() {
  return (
    <ProtectedRoute>
      <ReviewDashboard />
    </ProtectedRoute>
  );
}
