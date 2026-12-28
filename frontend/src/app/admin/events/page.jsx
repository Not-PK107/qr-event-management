'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { appConfig } from '../../../config/theme';
import { eventsApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function toDatetimeLocal(value) {
  if (!value) return '';
  return String(value).trim().replace(' ', 'T').slice(0, 16);
}

const EMPTY_FORM = {
  event_name: '',
  description: '',
  category: appConfig.categories[0] || 'Conference',
  venue: '',
  start_datetime: '',
  end_datetime: '',
  registration_deadline: '',
  capacity: 100,
  status: 'DRAFT'
};

function AdminEventsContent() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [posterFile, setPosterFile] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadEvents = async () => {
    try {
      const res = await eventsApi.list({ limit: 50 });
      setEvents(res.data || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPosterFile(null);
    setShowModal(true);
  };

  const openEdit = (ev) => {
    setEditingId(ev.ROWID);
    setForm({
      event_name: ev.event_name || '',
      description: ev.description || '',
      category: ev.category || 'Conference',
      venue: ev.venue || '',
      start_datetime: toDatetimeLocal(ev.start_datetime),
      end_datetime: toDatetimeLocal(ev.end_datetime),
      registration_deadline: toDatetimeLocal(ev.registration_deadline),
      capacity: ev.capacity || 100,
      status: ev.status || 'DRAFT'
    });
    setPosterFile(null);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      let saved;
      if (editingId) {
        const res = await eventsApi.update(editingId, form);
        saved = res.data;
      } else {
        const res = await eventsApi.create(form);
        saved = res.data;
      }
      if (posterFile && saved?.ROWID) {
        await eventsApi.uploadPoster(saved.ROWID, posterFile);
      }
      setShowModal(false);
      await loadEvents();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Manage Events</h1>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Create Event
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Event Name</th>
              <th>Category</th>
              <th>Venue</th>
              <th>Starts</th>
              <th>Seats</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev.ROWID}>
                <td>{ev.event_name}</td>
                <td>{ev.category}</td>
                <td>{ev.venue}</td>
                <td>{ev.start_datetime}</td>
                <td>{ev.registered_count} / {ev.capacity}</td>
                <td><StatusBadge status={ev.status} /></td>
                <td>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(ev)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: '1rem' }}>{editingId ? 'Edit Event' : 'Create Event'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Event Name</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={form.event_name}
                  onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    className="form-select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {appConfig.categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Venue</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Capacity</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Start Date &amp; Time</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  required
                  value={form.start_datetime}
                  onChange={(e) => setForm({ ...form, start_datetime: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">End Date &amp; Time</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  required
                  value={form.end_datetime}
                  onChange={(e) => setForm({ ...form, end_datetime: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Registration Deadline</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  required
                  value={form.registration_deadline}
                  onChange={(e) => setForm({ ...form, registration_deadline: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  rows={3}
                  className="form-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label"><Upload size={14} /> Event Poster (optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPosterFile(e.target.files?.[0] || null)}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminEventsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN']}>
      <AdminEventsContent />
    </ProtectedRoute>
  );
}
