'use client';

import React, { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { ticketsApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function MyTicketsContent() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeQr, setActiveQr] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    ticketsApi
      .getMy({ limit: 50 })
      .then((res) => setTickets(res.data || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleShowQr = async (ticket) => {
    setError('');
    try {
      const res = await ticketsApi.getQr(ticket.ROWID);
      setActiveQr({ ...res.data, event: ticket.event });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>My QR Tickets</h1>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="card">Loading tickets...</div>
      ) : tickets.length === 0 ? (
        <div className="card">You do not have any tickets yet.</div>
      ) : (
        <div className="grid-3">
          {tickets.map((t) => (
            <div key={t.ROWID} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Ticket #{t.ROWID}</span>
                <StatusBadge status={t.ticket_status} />
              </div>
              <h3 style={{ marginBottom: '0.35rem' }}>{t.event?.event_name || `Event #${t.event_id}`}</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                {t.event?.venue} &middot; {t.event?.start_datetime}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={t.ticket_status !== 'ACTIVE'}
                onClick={() => handleShowQr(t)}
              >
                <QrCode size={15} /> {t.ticket_status === 'ACTIVE' ? 'Show QR Pass' : t.ticket_status}
              </button>
            </div>
          ))}
        </div>
      )}

      {activeQr && (
        <div className="modal-backdrop" onClick={() => setActiveQr(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h2 style={{ marginBottom: '0.35rem' }}>{activeQr.event?.event_name}</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
              Ticket #{activeQr.ticketId} &middot; Present at Gate
            </p>
            <img
              src={activeQr.qrCodeDataUrl}
              alt="QR Pass"
              style={{ width: 240, height: 240, margin: '0 auto 1rem', display: 'block' }}
            />
            <button type="button" className="btn btn-outline" onClick={() => setActiveQr(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MyTicketsPage() {
  return (
    <ProtectedRoute allowedRoles={['PARTICIPANT', 'ADMIN']}>
      <MyTicketsContent />
    </ProtectedRoute>
  );
}
