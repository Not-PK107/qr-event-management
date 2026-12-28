'use client';

import React, { useEffect, useState } from 'react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { registrationsApi } from '../../../services/api';
import StatusBadge from '../../../components/StatusBadge';

function MyRegistrationsContent() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await registrationsApi.getMy({ limit: 50 });
      setItems(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCancel = async (id) => {
    setError('');
    try {
      await registrationsApi.cancel(id);
      setItems((prev) => prev.filter((item) => item.ROWID !== id));
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>My Registrations</h1>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="card">Loading registrations...</div>
      ) : items.length === 0 ? (
        <div className="card">No registrations found.</div>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Venue</th>
                <th>Registered At</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((reg) => (
                <tr key={reg.ROWID}>
                  <td>{reg.event?.event_name || `#${reg.event_id}`}</td>
                  <td>{reg.event?.venue || '-'}</td>
                  <td>{reg.registered_at}</td>
                  <td><StatusBadge status={reg.registration_status} /></td>
                  <td>
                    {reg.registration_status === 'CONFIRMED' && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleCancel(reg.ROWID)}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function MyRegistrationsPage() {
  return (
    <ProtectedRoute allowedRoles={['PARTICIPANT', 'ADMIN']}>
      <MyRegistrationsContent />
    </ProtectedRoute>
  );
}
