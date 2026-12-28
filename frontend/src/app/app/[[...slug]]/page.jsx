'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Catch-all for legacy /app/ redirect paths from Catalyst Hosted Auth.
 */
export default function LegacyAppRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/');
  }, [router]);

  return <div className="card">Redirecting...</div>;
}
