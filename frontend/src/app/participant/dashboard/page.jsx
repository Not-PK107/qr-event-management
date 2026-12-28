'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Ticket } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { useAuth } from '../../../context/AuthContext';
import { registrationsApi, ticketsApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function ParticipantDashboardContent() {
  const { user } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    Promise.all([
      registrationsApi.getMy({ limit: 5 }).catch(() => ({ data: [] })),
      ticketsApi.getMy({ limit: 5 }).catch(() => ({ data: [] }))
    ]).then(([regRes, tkRes]) => {
      setRegistrations(regRes.data || []);
      setTickets(tkRes.data || []);
    });
  }, []);

  const activeTickets = tickets.filter((t) => t.ticket_status === 'ACTIVE').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Welcome, {user?.name}</h1>
          <p style={{ color: 'var(--text-muted)' }}>Manage your event registrations and QR passes.</p>
        </div>
        <Link href="/events" className="btn btn-primary">
          Browse Events
        </Link>
      </div>

      <div className="grid-3" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="stat-label">My Registrations</div>
          <div className="stat-value">{registrations.length}</div>
        </div>
        <div className="card">
          <div className="stat-label">Active QR Tickets</div>
          <div className="stat-value">{activeTickets}</div>
        </div>
        <div className="card">
          <div className="stat-label">Account Role</div>
          <div className="stat-value" style={{ fontSize: '1.35rem' }}>{user?.role}</div>
        </div>
      </div>

      <div className="card">
        <div className="page-header">
          <h3>Recent Registrations</h3>
          <Link href="/participant/tickets" className="btn btn-outline btn-sm">
            <Ticket size={14} /> Open QR Tickets
          </Link>
        </div>
        {registrations.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>You have not registered for any events yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {registrations.map((r) => (
                  <tr key={r.ROWID}>
                    <td>{r.event?.event_name || `Event #${r.event_id}`}</td>
                    <td><Calendar size={14} /> {r.event?.start_datetime || r.registered_at}</td>
                    <td><StatusBadge status={r.registration_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ParticipantDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['PARTICIPANT', 'ADMIN']}>
      <ParticipantDashboardContent />
    </ProtectedRoute>
  );
}
