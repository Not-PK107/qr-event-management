'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '../../services/api';
import { appConfig } from '../../config/theme';
import { useAuth } from '../../context/AuthContext';

function LoginContent() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState('login');
  const [accountType, setAccountType] = useState('PARTICIPANT');
  const [adminPasskey, setAdminPasskey] = useState('');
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
    if (user) {
      if (user.role === 'ADMIN') router.replace('/admin/dashboard');
      else if (user.role === 'STAFF') router.replace('/staff/events');
      else router.replace('/participant/dashboard');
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
        account_type: accountType
      };
      if (accountType === 'ADMIN') {
        payload.admin_passkey = adminPasskey;
      }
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
    if (accountType === 'ADMIN' && !adminPasskey.trim()) {
      setError('Please enter the Admin Passkey before signing in as Admin.');
      return;
    }

    const params = new URLSearchParams({ account_type: accountType });
    if (accountType === 'ADMIN') {
      params.set('admin_passkey', adminPasskey);
    }
    window.location.href = `${appConfig.apiBaseUrl}/auth/zoho?${params.toString()}`;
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
        <div className="form-group">
          <label className="form-label">Portal Role</label>
          <select
            className="form-select"
            value={accountType}
            onChange={(e) => {
              setAccountType(e.target.value);
              setAdminPasskey('');
              setError('');
            }}
          >
            <option value="PARTICIPANT">Participant</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>

        {accountType === 'ADMIN' && (
          <div className="form-group">
            <label className="form-label">Admin Passkey</label>
            <input
              type="password"
              className="form-input"
              placeholder="Enter admin passkey"
              required
              value={adminPasskey}
              onChange={(e) => setAdminPasskey(e.target.value)}
            />
          </div>
        )}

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
