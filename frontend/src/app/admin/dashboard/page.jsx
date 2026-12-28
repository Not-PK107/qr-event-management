'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { eventsApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function AdminDashboardContent() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    eventsApi
      .list({ limit: 50 })
      .then((res) => setEvents(res.data || []))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!events) return <div className="card">Loading admin dashboard...</div>;

  const publishedCount = events.filter((e) => e.status === 'PUBLISHED').length;
  const totalRegistrations = events.reduce((sum, e) => sum + Number(e.registered_count || 0), 0);

  return (
    <div>
      <div className="page-header">
        <h1>Admin Dashboard</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Link href="/admin/events" className="btn btn-primary btn-sm">
            Manage Events
          </Link>
          <Link href="/admin/staff" className="btn btn-outline btn-sm">
            Manage Staff
          </Link>
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="stat-label">Total Events</div>
          <div className="stat-value">{events.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Published Events</div>
          <div className="stat-value">{publishedCount}</div>
        </div>
        <div className="card">
          <div className="stat-label">Confirmed Registrations</div>
          <div className="stat-value">{totalRegistrations}</div>
        </div>
      </div>

      <div className="card table-wrap">
        <h3 style={{ marginBottom: '1rem' }}>Event Overview</h3>
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Category</th>
              <th>Status</th>
              <th>Registrations</th>
              <th>Remaining Seats</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev.ROWID}>
                <td>{ev.event_name}</td>
                <td>{ev.category}</td>
                <td><StatusBadge status={ev.status} /></td>
                <td>{ev.registered_count} / {ev.capacity}</td>
                <td>{ev.remaining_seats}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN']}>
      <AdminDashboardContent />
    </ProtectedRoute>
  );
}
