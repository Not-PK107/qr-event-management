'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, LogOut, QrCode, ShieldCheck, User } from 'lucide-react';
import { appConfig } from '../config/theme';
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
            <Calendar size={22} />
            <span>{appConfig.appName}</span>
          </Link>

          <nav className="nav-links">
            <Link href="/events" className={navCls('/events')}>
              Events
            </Link>

            {user?.role === 'PARTICIPANT' && (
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

            {user?.role === 'STAFF' && (
              <>
                <Link href="/staff/events" className={navCls('/staff/events')}>
                  Assigned Events
                </Link>
                <Link href="/staff/scanner" className={navCls('/staff/scanner')}>
                  <QrCode size={15} /> Scan QR
                </Link>
              </>
            )}

            {user?.role === 'ADMIN' && (
              <>
                <Link href="/admin/dashboard" className={navCls('/admin/dashboard')}>
                  <ShieldCheck size={15} /> Admin
                </Link>
                <Link href="/admin/events" className={navCls('/admin/events')}>
                  Manage Events
                </Link>
                <Link href="/admin/staff" className={navCls('/admin/staff')}>
                  Staff
                </Link>
                <Link href="/staff/scanner" className={navCls('/staff/scanner')}>
                  Scanner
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
              <Link href="/login" className="btn btn-primary btn-sm">
                Login / Sign Up
              </Link>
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
