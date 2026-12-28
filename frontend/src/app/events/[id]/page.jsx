'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Calendar, Clock, MapPin, Ticket, Users } from 'lucide-react';
import { eventsApi, registrationsApi } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import StatusBadge from '../../../components/StatusBadge';

export default function EventDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState('');
  const [ticketResult, setTicketResult] = useState(null);

  const loadEvent = async () => {
    setLoading(true);
    try {
      const res = await eventsApi.get(id);
      setEvent(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) loadEvent();
  }, [id]);

  const handleRegister = async () => {
    setError('');
    setRegistering(true);
    try {
      const res = await registrationsApi.register(event.ROWID);
      if (res.data?.event) {
        setEvent(res.data.event);
      }
      setTicketResult(res.data);
      await loadEvent();
    } catch (err) {
      setError(err.message);
    } finally {
      setRegistering(false);
    }
  };

  if (loading) return <div className="card">Loading event details...</div>;
  if (!event) return <div className="alert alert-error">{error || 'Event not found'}</div>;

  const isFull = Number(event.remaining_seats) <= 0;

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <div className="card">
        {event.poster_key && (
          <img
            src={eventsApi.getPosterUrl(event.ROWID)}
            alt={event.event_name}
            style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 10, marginBottom: '1.25rem' }}
          />
        )}

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span className="badge badge-info">{event.category}</span>
          <StatusBadge status={event.status} />
        </div>

        <h1 style={{ marginBottom: '0.75rem' }}>{event.event_name}</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', whiteSpace: 'pre-line' }}>
          {event.description || 'No description provided.'}
        </p>

        <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
          <div className="card" style={{ background: 'rgba(2, 6, 23, 0.55)' }}>
            <p><MapPin size={16} /> <strong>Venue:</strong> {event.venue}</p>
            <p><Calendar size={16} /> <strong>Starts:</strong> {event.start_datetime}</p>
            <p><Calendar size={16} /> <strong>Ends:</strong> {event.end_datetime}</p>
          </div>
          <div className="card" style={{ background: 'rgba(2, 6, 23, 0.55)' }}>
            <p><Clock size={16} /> <strong>Reg. Deadline:</strong> {event.registration_deadline}</p>
            <p><Users size={16} /> <strong>Capacity:</strong> {event.capacity}</p>
            <p><Ticket size={16} /> <strong>Remaining Seats:</strong> {event.remaining_seats}</p>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {user ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={registering || isFull || event.status !== 'PUBLISHED'}
            onClick={handleRegister}
          >
            {registering ? 'Registering...' : isFull ? 'Event Full' : 'Register & Get QR Ticket'}
          </button>
        ) : (
          <Link href="/login" className="btn btn-primary">
            Sign In to Register
          </Link>
        )}
      </div>

      {ticketResult && (
        <div className="modal-backdrop" onClick={() => setTicketResult(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h2 style={{ marginBottom: '0.5rem' }}>Registration Confirmed!</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Show this QR pass at the event check-in gate.
            </p>
            <img
              src={ticketResult.qrCodeDataUrl}
              alt="QR Ticket"
              style={{ width: 220, height: 220, margin: '0 auto 1rem', display: 'block' }}
            />
            <p style={{ fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              Ticket #{ticketResult.ticket?.ROWID}
            </p>
            {ticketResult.emailStatus && (
              <div style={{ fontSize: '0.82rem', color: ticketResult.emailStatus.skipped ? 'var(--warning)' : 'var(--success)', marginBottom: '1rem' }}>
                {ticketResult.emailStatus.skipped ? (
                  `Email notice: ${ticketResult.emailStatus.reason}`
                ) : ticketResult.emailStatus.previewUrl ? (
                  <>
                    Test email generated!{' '}
                    <a
                      href={ticketResult.emailStatus.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#60a5fa', textDecoration: 'underline' }}
                    >
                      Open Email Preview
                    </a>
                  </>
                ) : (
                  'Confirmation email with your QR ticket has been sent!'
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
              <Link href="/participant/tickets" className="btn btn-primary btn-sm">
                View My Tickets
              </Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setTicketResult(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
