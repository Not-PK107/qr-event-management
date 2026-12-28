'use client';

import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { authApi, eventsApi, staffApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function AdminStaffContent() {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [staffList, setStaffList] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      eventsApi.list({ limit: 50 }),
      authApi.listUsers({ limit: 100 })
    ])
      .then(([evRes, uRes]) => {
        const evs = evRes.data || [];
        setEvents(evs);
        if (evs.length > 0) setSelectedEventId(String(evs[0].ROWID));
        setUsers(uRes.data || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  const loadStaff = async (eventId) => {
    if (!eventId) return;
    try {
      const res = await staffApi.listEventStaff(eventId);
      setStaffList(res.data || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadStaff(selectedEventId);
  }, [selectedEventId]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedEventId || !selectedUserId) return;
    setError('');
    try {
      await staffApi.assign({ event_id: selectedEventId, user_id: selectedUserId });
      setSelectedUserId('');
      await loadStaff(selectedEventId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async (assignmentId) => {
    setError('');
    try {
      await staffApi.remove(assignmentId);
      await loadStaff(selectedEventId);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Staff Management</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <form onSubmit={handleAssign} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
          <div style={{ flex: '1 1 220px' }}>
            <label className="form-label">Event</label>
            <select
              className="form-select"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
            >
              {events.map((ev) => (
                <option key={ev.ROWID} value={ev.ROWID}>{ev.event_name}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: '1 1 220px' }}>
            <label className="form-label">Assign User as Staff</label>
            <select
              className="form-select"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              <option value="">-- Select user --</option>
              {users.map((u) => (
                <option key={u.ROWID} value={u.ROWID}>
                  {u.name} ({u.email}) — {u.role}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={!selectedUserId}>
            <UserPlus size={16} /> Assign Staff
          </button>
        </form>
      </div>

      <div className="card table-wrap">
        <h3 style={{ marginBottom: '1rem' }}>Assigned Gate Staff</h3>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Assigned At</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {staffList.length === 0 ? (
              <tr><td colSpan={5}>No staff assigned to this event.</td></tr>
            ) : (
              staffList.map((item) => (
                <tr key={item.ROWID}>
                  <td>{item.staff?.name || '-'}</td>
                  <td>{item.staff?.email || '-'}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>{item.assigned_at}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleRemove(item.ROWID)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminStaffPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN']}>
      <AdminStaffContent />
    </ProtectedRoute>
  );
}
