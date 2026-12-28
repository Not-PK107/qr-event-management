'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, MapPin, QrCode } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { staffApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function StaffEventsContent() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    staffApi
      .getMyAssignedEvents()
      .then((res) => setEvents(res.data || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Assigned Events</h1>
        <Link href="/staff/scanner" className="btn btn-primary">
          <QrCode size={16} /> Open QR Scanner
        </Link>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="card">Loading assigned events...</div>
      ) : events.length === 0 ? (
        <div className="card">No events assigned to you yet.</div>
      ) : (
        <div className="grid-3">
          {events.map((ev) => (
            <div key={ev.ROWID} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span className="badge badge-info">{ev.category}</span>
                <StatusBadge status={ev.status} />
              </div>
              <h3 style={{ marginBottom: '0.4rem' }}>{ev.event_name}</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                <MapPin size={14} /> {ev.venue}
              </p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                <Calendar size={14} /> {ev.start_datetime}
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link href={`/staff/scanner?eventId=${ev.ROWID}`} className="btn btn-primary btn-sm">
                  Scan Tickets
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function StaffEventsPage() {
  return (
    <ProtectedRoute allowedRoles={['STAFF', 'ADMIN']}>
      <StaffEventsContent />
    </ProtectedRoute>
  );
}
