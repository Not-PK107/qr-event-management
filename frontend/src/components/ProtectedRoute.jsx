'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <div className="card">Loading session...</div>;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="alert alert-error">
        Access denied. Your role ({user.role}) does not have permission to view this page.
      </div>
    );
  }

  return children;
}
