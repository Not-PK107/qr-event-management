'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, MapPin, Search, Users } from 'lucide-react';
import { appConfig } from '../../config/theme';
import { eventsApi } from '../../services/api';

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await eventsApi.list({
        search: search || undefined,
        category: category || undefined,
        limit: 30
      });
      setEvents(res.data || []);
    } catch (_) {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEvents();
    }, 250);
    return () => clearTimeout(timer);
  }, [category, search]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadEvents();
  };

  return (
    <div>
      <div className="page-header">
        <h1>Discover Events</h1>
      </div>

      <form
        onSubmit={handleSearch}
        className="card"
        style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}
      >
        <div style={{ flex: '1 1 240px', position: 'relative' }}>
          <input
            type="text"
            className="form-input"
            placeholder="Search events by title, venue, or keyword..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="form-select"
          style={{ flex: '0 1 200px' }}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All Categories</option>
          {appConfig.categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary">
          <Search size={16} /> Search
        </button>
      </form>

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
              <h3 style={{ margin: '0.5rem 0' }}>{ev.event_name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
                <MapPin size={14} style={{ verticalAlign: 'middle' }} /> {ev.venue}
              </p>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.9rem' }}>
                <Calendar size={14} style={{ verticalAlign: 'middle' }} /> {ev.start_datetime}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  <Users size={14} style={{ verticalAlign: 'middle' }} /> {ev.remaining_seats} / {ev.capacity} left
                </span>
                <Link href={`/events/${ev.ROWID}`} className="btn btn-primary btn-sm">
                  View Event
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
