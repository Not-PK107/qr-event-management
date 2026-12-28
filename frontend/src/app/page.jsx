'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, QrCode, Search, Sparkles, Users } from 'lucide-react';
import { appConfig } from '../config/theme';
import { eventsApi } from '../services/api';

export default function LandingPage() {
  const [events, setEvents] = useState([]);
  const [featuredIdx, setFeaturedIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      eventsApi
        .list({
          search: search.trim() || undefined,
          category: category || undefined,
          limit: 12
        })
        .then((res) => {
          setEvents(res.data || []);
          setFeaturedIdx(0);
        })
        .catch(() => setEvents([]))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [search, category]);

  useEffect(() => {
    if (events.length <= 1) return;
    const interval = setInterval(() => {
      setFeaturedIdx((prev) => (prev + 1) % events.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [events.length]);

  const featured = events.length > 0 ? events[featuredIdx % events.length] : null;
  const totalSpots = events.reduce((sum, e) => sum + Number(e.remaining_seats || 0), 0);

  return (
    <div>
      <section className="hero-split">
        <div>
          <h1 className="hero-title">
            Every event.
            <br />
            One tap to get in.
          </h1>
          <p className="hero-subtitle">
            Browse what&apos;s happening across {appConfig.orgName} and walk in with an instant QR
            pass — no forms, no printouts, no waiting at the gate.
          </p>

          <div className="hero-search-wrap">
            <Search size={17} className="hero-search-icon" />
            <input
              type="text"
              className="hero-search-input"
              placeholder="Search by event, description, or venue..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="hero-stats">
            <div>
              <span className="hero-stat-num">{events.length}</span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>events live</span>
            </div>
            <div className="hero-stat-sep" />
            <div>
              <span className="hero-stat-num">{totalSpots}</span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>spots open</span>
            </div>
            <div className="hero-stat-sep" />
            <div>
              <span className="hero-stat-num">{appConfig.categories.length}</span>{' '}
              <span style={{ color: 'var(--text-muted)' }}>categories</span>
            </div>
          </div>
        </div>

        <div>
          <div className="pass-card">
            <div key={featured ? featured.ROWID : 'empty'} className="pass-content-animate">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <span className="pass-pill">
                  <Sparkles size={12} /> Digital pass
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  #{featured ? String(featured.ROWID).slice(-4) : 'EH-01'}
                </span>
              </div>

              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                {featured ? 'Featured upcoming event' : 'Instant QR Admission'}
              </p>
              <h3 className="pass-title-clamp">
                {featured ? featured.event_name : `${appConfig.appName} Gate Pass`}
              </h3>
              <p className="pass-meta-line" style={{ marginBottom: '0.25rem' }}>
                <MapPin size={13} style={{ verticalAlign: 'middle' }} />{' '}
                {featured ? featured.venue : 'Main Campus Auditorium'}
              </p>
              <p className="pass-meta-line">
                <Calendar size={13} style={{ verticalAlign: 'middle' }} />{' '}
                {featured ? featured.start_datetime : 'Instant check-in'}
              </p>

              <div className="pass-divider" />

              <div className="pass-qr-box">
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#4f46e5' }}>
                    Verified QR Pass
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.15rem' }}>
                    {featured ? `${featured.remaining_seats} seats available` : 'Ready for gate scan'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Zero-PII encrypted token
                  </div>
                </div>
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    flexShrink: 0
                  }}
                >
                  <QrCode size={32} />
                </div>
              </div>

              <div style={{ marginTop: '1.1rem', display: 'flex', gap: '0.5rem' }}>
                {featured ? (
                  <Link href={`/events/${featured.ROWID}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    Reserve Spot <ArrowRight size={14} />
                  </Link>
                ) : (
                  <a href="#events-list" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    Explore Events <ArrowRight size={14} />
                  </a>
                )}
                <Link href="/login" className="btn btn-outline btn-sm">
                  Sign In
                </Link>
              </div>
            </div>

            {events.length > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.4rem', marginTop: '0.9rem' }}>
                {events.map((ev, idx) => (
                  <button
                    key={ev.ROWID}
                    type="button"
                    aria-label={`Show ${ev.event_name}`}
                    onClick={() => setFeaturedIdx(idx)}
                    style={{
                      width: idx === featuredIdx % events.length ? 18 : 7,
                      height: 7,
                      borderRadius: 999,
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      transition: 'all 0.25s',
                      background:
                        idx === featuredIdx % events.length
                          ? 'linear-gradient(135deg, #3b82f6, #a855f7)'
                          : 'rgba(148, 163, 184, 0.35)'
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div id="events-list" className="page-header" style={{ marginBottom: '1rem' }}>
        <h2>Upcoming Events</h2>
      </div>

      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${category === '' ? 'active' : ''}`}
          onClick={() => setCategory('')}
        >
          All
        </button>
        {appConfig.categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`pill-tab ${category === cat ? 'active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="card">No matching events found.</div>
      ) : (
        <div className="grid-3">
          {events.map((ev) => (
            <div key={ev.ROWID} className="card">
              {ev.poster_key && (
                <img src={eventsApi.getPosterUrl(ev.ROWID)} alt={ev.event_name} className="poster-img" />
              )}
              <span className="badge badge-info">{ev.category}</span>
              <h3 style={{ margin: '0.55rem 0' }}>{ev.event_name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.45rem' }}>
                <MapPin size={14} style={{ verticalAlign: 'middle' }} /> {ev.venue}
              </p>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.9rem' }}>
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
