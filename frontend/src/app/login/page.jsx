'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '../../services/api';
import { appConfig } from '../../config/theme';
import { useAuth } from '../../context/AuthContext';

function LoginContent() {
  const { user, setUser, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
            } catch (_) {
              catalystUser = null;
            }
            break;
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        email,
        password,
        account_type: 'PARTICIPANT'
      };
      if (mode === 'signup') {
        payload.name = name;
      }

      const res =
        mode === 'login' ? await authApi.login(payload) : await authApi.signup(payload);

      setUser(res.data);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleZohoLogin = () => {
    setError('');
    const authOrigin =
      (typeof window !== 'undefined' && window.location.origin) || appConfig.catalystDomain;
    if (!authOrigin) {
      setError('Catalyst domain is not configured. Set NEXT_PUBLIC_CATALYST_DOMAIN in your env.');
      return;
    }

    const hostedLoginUrl = `${authOrigin}/__catalyst/auth/login`;
    const callbackUrl = `${authOrigin}/login?catalyst_auth=1`;
    window.location.href = `${hostedLoginUrl}?service_url=${encodeURIComponent(callbackUrl)}`;
  };

  return (
    <div style={{ maxWidth: 440, margin: '2rem auto' }} className="card">
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button
          type="button"
          className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-outline'}`}
          style={{ flex: 1 }}
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign In
        </button>
        <button
          type="button"
          className={`btn ${mode === 'signup' ? 'btn-primary' : 'btn-outline'}`}
          style={{ flex: 1 }}
          onClick={() => {
            setMode('signup');
            setError('');
          }}
        >
          Sign Up
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        {mode === 'signup' && (
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Alex Morgan"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Email Address</label>
          <input
            type="email"
            className="form-input"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Password</label>
          <input
            type="password"
            className="form-input"
            placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
            required
            minLength={mode === 'signup' ? 6 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={submitting}
        >
          {submitting
            ? mode === 'login'
              ? 'Signing In...'
              : 'Creating Account...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
        </button>
      </form>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          margin: '1.15rem 0',
          color: 'var(--text-muted)',
          fontSize: '0.82rem'
        }}
      >
        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        <span>or</span>
        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
      </div>

      <button
        type="button"
        className="btn btn-outline"
        style={{ width: '100%', gap: '0.6rem' }}
        onClick={handleZohoLogin}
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
        <span>Continue with Zoho</span>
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
