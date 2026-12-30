'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getMe();
      setUser(res.data);
    } catch (_) {
      try {
        if (typeof window !== 'undefined' && window.catalyst?.auth?.isUserAuthenticated) {
          const authRes = await window.catalyst.auth.isUserAuthenticated();
          const catalystUser = authRes?.content || authRes;
          if (catalystUser?.email_id || catalystUser?.user_id) {
            const syncRes = await authApi.catalystSync({
              account_type: 'PARTICIPANT',
              user_id: catalystUser.user_id,
              email_id: catalystUser.email_id,
              first_name: catalystUser.first_name,
              last_name: catalystUser.last_name,
              zuid: catalystUser.zuid
            });
            setUser(syncRes.data);
            return;
          }
        }
      } catch (_) {
        // Not authenticated in Catalyst either
      }
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (_) {
      // Ignore network errors on logout
    }
    setUser(null);
    if (typeof window !== 'undefined') {
      if (window.catalyst?.auth?.signOut) {
        window.catalyst.auth.signOut(window.location.origin);
        return;
      }
      window.location.href = '/';
    }
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
