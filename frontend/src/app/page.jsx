'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import { appConfig } from '../config/theme';
import { eventsApi } from '../services/api';

export default function LandingPage() {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    eventsApi
      .list({ limit: 6 })
      .then((res) => setEvents(res.data || []))
      .catch(() => setEvents([]));
  }, []);

  return (
    <div>
      <section className="hero">
        <h1>Discover &amp; Manage Events Seamlessly</h1>
        <p>
          {appConfig.orgName}&apos;s unified platform for conferences, workshops, hackathons, and
          community events — with instant QR tickets and real-time gate check-in.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link href="/events" className="btn" style={{ background: '#fff', color: 'var(--primary)' }}>
            Explore Events <ArrowRight size={16} />
          </Link>
          <Link href="/login" className="btn" style={{ borderColor: '#fff', color: '#fff', background: 'transparent' }}>
            Sign In / Register
          </Link>
        </div>
      </section>

      <div className="page-header">
        <h2>Upcoming Events</h2>
        <Link href="/events" className="btn btn-outline btn-sm">
          View All
        </Link>
      </div>

      {events.length === 0 ? (
        <div className="card">No published events yet. Check back soon!</div>
      ) : (
        <div className="grid-3">
          {events.map((ev) => (
            <div key={ev.ROWID} className="card">
              {ev.poster_key && (
                <img src={eventsApi.getPosterUrl(ev.ROWID)} alt={ev.event_name} className="poster-img" />
              )}
              <span className="badge badge-info">{ev.category}</span>
              <h3 style={{ margin: '0.5rem 0' }}>{ev.event_name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.75rem' }}>
                <MapPin size={14} style={{ verticalAlign: 'middle' }} /> {ev.venue}
              </p>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                <Calendar size={14} style={{ verticalAlign: 'middle' }} /> {ev.start_datetime}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  <Users size={14} style={{ verticalAlign: 'middle' }} /> {ev.remaining_seats} seats left
                </span>
                <Link href={`/events/${ev.ROWID}`} className="btn btn-primary btn-sm">
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
