'use client';

import React, { useEffect } from 'react';
import { AuthProvider } from '../context/AuthContext';
import { applyThemeVariables } from '../config/theme';
import Layout from './Layout';

export default function Providers({ children }) {
  useEffect(() => {
    applyThemeVariables();
  }, []);

  return (
    <AuthProvider>
      <Layout>{children}</Layout>
    </AuthProvider>
  );
}
