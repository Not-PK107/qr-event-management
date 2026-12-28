import React from 'react';

const VARIANT_MAP = {
  PUBLISHED: 'badge-success',
  ACTIVE: 'badge-success',
  CONFIRMED: 'badge-success',
  SUCCESS: 'badge-success',
  COMPLETED: 'badge-info',
  USED: 'badge-info',
  DRAFT: 'badge-warning',
  DUPLICATE: 'badge-warning',
  CANCELLED: 'badge-danger',
  REVOKED: 'badge-danger',
  INVALID: 'badge-danger',
  INACTIVE: 'badge-neutral'
};

export default function StatusBadge({ status }) {
  const cls = VARIANT_MAP[status] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{status}</span>;
}
