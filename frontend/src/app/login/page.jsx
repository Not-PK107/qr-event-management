'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '../../services/api';
import { appConfig, redirectToCatalystAuth } from '../../config/theme';
import { useAuth } from '../../context/AuthContext';

function LoginContent() {
  const { user, setUser, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const oauthErr = searchParams.get('error');
    if (oauthErr) setError(oauthErr);
  }, [searchParams]);

  useEffect(() => {
    if (user || loading) return;
    if (searchParams.get('catalyst_auth') !== '1') return;

    let cancelled = false;
    (async () => {
      setSubmitting(true);
      setError('');
      try {
        let catalystUser = null;
        const start = Date.now();
        while (Date.now() - start < 4000) {
          if (typeof window !== 'undefined' && window.catalyst?.auth?.isUserAuthenticated) {
            try {
              const authRes = await window.catalyst.auth.isUserAuthenticated();
              catalystUser = authRes?.content || authRes;
              break;
            } catch (err) {
              const status = err?.status || err?.code;
              if (status === 401 || status === 404) {
                catalystUser = null;
                break;
              }
            }
          }
          await new Promise((r) => setTimeout(r, 100));
        }

        const res = await authApi.catalystSync({
          account_type: 'PARTICIPANT',
          ...(catalystUser
            ? {
                user_id: catalystUser.user_id,
                email_id: catalystUser.email_id,
                first_name: catalystUser.first_name,
                last_name: catalystUser.last_name,
                zuid: catalystUser.zuid
              }
            : {})
        });
        if (!cancelled && res?.data) {
          setUser(res.data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Catalyst authentication failed.');
        }
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, setUser, user, loading]);

  useEffect(() => {
    if (user) {
      router.replace('/participant/dashboard');
    }
  }, [user, router]);

  const handleZohoLogin = () => {
    setError('');
    if (!redirectToCatalystAuth()) {
      setError('Catalyst domain is not configured. Set NEXT_PUBLIC_CATALYST_DOMAIN in your env.');
    }
  };

  useEffect(() => {
    if (loading || user || submitting) return;
    if (searchParams.get('catalyst_auth') === '1' || searchParams.get('error')) return;

    handleZohoLogin();
  }, [loading, user, submitting, searchParams]);

  return (
    <div style={{ maxWidth: 440, margin: '2rem auto', textAlign: 'center' }} className="card">
      <h2 style={{ marginBottom: '0.5rem' }}>
        {error ? `Welcome to ${appConfig.appName}` : 'Redirecting to Zoho Catalyst...'}
      </h2>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '1.5rem' }}>
        {error
          ? 'Sign in or create an account using Zoho Catalyst Authentication.'
          : 'Please wait while we redirect you to Zoho Catalyst Authentication.'}
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <button
        type="button"
        className="btn btn-primary"
        style={{ width: '100%', gap: '0.6rem' }}
        onClick={handleZohoLogin}
        disabled={submitting}
      >
        <svg
          width="28"
          height="14"
          viewBox="0 0 64 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect x="1" y="4" width="13" height="20" rx="3" fill="#E42527" transform="rotate(-6 7 14)" />
          <rect x="17" y="4" width="13" height="20" rx="3" fill="#23A455" transform="rotate(4 23 14)" />
          <rect x="33" y="4" width="13" height="20" rx="3" fill="#226DB4" transform="rotate(-4 39 14)" />
          <rect x="49" y="4" width="13" height="20" rx="3" fill="#F9B218" transform="rotate(6 55 14)" />
        </svg>
        <span>{submitting ? 'Signing you in...' : 'Sign In / Sign Up with Zoho'}</span>
      </button>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="card">Loading login...</div>}>
      <LoginContent />
    </Suspense>
  );
}
