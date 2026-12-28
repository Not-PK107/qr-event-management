'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function LoginPage() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [accountType, setAccountType] = useState('PARTICIPANT');
  const [adminPasskey, setAdminPasskey] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
    </div>
  );
}
