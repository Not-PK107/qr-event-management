'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, User } from 'lucide-react';
import { appConfig, redirectToCatalystAuth } from '../config/theme';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  const navCls = (href) => `nav-link ${pathname === href ? 'active' : ''}`;

  return (
    <div>
      <header className="navbar">
        <div className="container navbar-inner">
          <Link href="/" className="brand">
            <span className="brand-icon-wrap">
              <svg viewBox="0 0 32 32" fill="none" width="32" height="32" aria-hidden="true">
                <path
                  d="M4 10c0-1.1.9-2 2-2h20a2 2 0 0 1 2 2v3a2.5 2.5 0 0 0 0 5v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2.5 2.5 0 0 0 0-5v-3Z"
                  fill="url(#navTicketGrad)"
                />
                <line x1="16" y1="8" x2="16" y2="24" stroke="#05060b" strokeWidth="1.5" strokeDasharray="2 2" />
                <defs>
                  <linearGradient id="navTicketGrad" x1="4" y1="8" x2="28" y2="24" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#60A5FA" />
                    <stop offset="1" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="live-dot" />
            </span>
            <span>{appConfig.appName}</span>
          </Link>

          <nav className="nav-links">
            <Link href="/" className={navCls('/')}>
              Events
            </Link>

            {user && (
              <>
                <Link href="/participant/dashboard" className={navCls('/participant/dashboard')}>
                  Dashboard
                </Link>
                <Link href="/participant/registrations" className={navCls('/participant/registrations')}>
                  Registrations
                </Link>
                <Link href="/participant/tickets" className={navCls('/participant/tickets')}>
                  Tickets
                </Link>
              </>
            )}

            {user ? (
              <>
                <Link href="/profile" className={navCls('/profile')}>
                  <User size={15} /> {user.name}
                </Link>
                <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
                  <LogOut size={14} /> Logout
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={redirectToCatalystAuth}
              >
                Login / Sign Up
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="main-content">
        <div className="container">{children}</div>
      </main>

      <footer className="footer">
        <div className="container">
          {appConfig.appName} &middot; {appConfig.orgName} &middot; Powered by Zoho Catalyst
        </div>
      </footer>
    </div>
  );
}
