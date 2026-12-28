'use client';

import React, { Suspense, useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, AlertTriangle, Hash, RotateCcw } from 'lucide-react';
import ProtectedRoute from '../../../components/ProtectedRoute';
import { staffApi } from '../../../services/api';

function QrScannerContent() {
  const searchParams = useSearchParams();
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState(searchParams.get('eventId') || '');
  const [cameraActive, setCameraActive] = useState(true);
  const [cameraStatus, setCameraStatus] = useState('Starting camera...');
  const [cameraError, setCameraError] = useState('');
  const [ticketIdInput, setTicketIdInput] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const processingRef = useRef(false);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    staffApi
      .getMyAssignedEvents()
      .then((res) => {
        const list = res.data || [];
        setEvents(list);
        if (!selectedEventId && list.length > 0) {
          setSelectedEventId(String(list[0].ROWID));
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  const submitCheckIn = useCallback(
    async ({ qrPayload, ticketId }) => {
      if (!selectedEventId || processingRef.current) return;
      processingRef.current = true;
      setProcessing(true);
      setError('');
      setResult(null);
      try {
        const payload = { event_id: selectedEventId };
        if (ticketId) payload.ticket_id = ticketId.trim().replace(/^#/, '');
        else payload.qr_payload = qrPayload;

        const res = await staffApi.checkIn(payload);
        setResult(res.data);
        setTicketIdInput('');
      } catch (err) {
        setError(err.message);
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [selectedEventId]
  );

  useEffect(() => {
    if (!selectedEventId || !cameraActive) {
      stopCameraTracks();
      setCameraStatus('Camera paused');
      return;
    }

    let cancelled = false;
    let rafId = null;

    async function startCamera() {
      setCameraError('');
      setCameraStatus('Requesting camera access...');
      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is unavailable in this browser/context (requires localhost or HTTPS).');
        setCameraStatus('Unavailable');
        return;
      }

      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false
          });
        } catch (_) {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setCameraStatus('Scanning — hold QR code steady inside the frame');
        }

        const scanFrame = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert'
            });
            if (code?.data) {
              // Capture single QR and immediately stop camera
              cancelled = true;
              stopCameraTracks();
              setCameraActive(false);
              setCameraStatus('QR captured — camera stopped');
              submitCheckIn({ qrPayload: code.data });
              return;
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };

        rafId = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera access in browser settings or use Ticket ID check-in below.'
              : `Unable to start camera: ${err?.message || err?.name || 'Unknown error'}`
          );
          setCameraStatus('Camera error');
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCameraTracks();
    };
  }, [selectedEventId, cameraActive, submitCheckIn, stopCameraTracks]);

  const handleScanNext = () => {
    setResult(null);
    setError('');
    setCameraError('');
    setCameraActive(true);
  };

  const handleTicketIdSubmit = (e) => {
    e.preventDefault();
    if (!ticketIdInput.trim()) return;
    submitCheckIn({ ticketId: ticketIdInput });
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div className="page-header">
        <h1>Gate QR Scanner</h1>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setCameraError('');
            setCameraActive((prev) => !prev);
          }}
        >
          {cameraActive ? <><CameraOff size={15} /> Stop Camera</> : <><Camera size={15} /> Start Camera</>}
        </button>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-group">
          <label className="form-label">Select Event</label>
          <select
            className="form-select"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            <option value="">-- Choose an event --</option>
            {events.map((ev) => (
              <option key={ev.ROWID} value={ev.ROWID}>
                {ev.event_name}
              </option>
            ))}
          </select>
        </div>

        {selectedEventId && cameraActive && (
          <div style={{ maxWidth: 440, margin: '0 auto 1.25rem' }}>
            <div
              style={{
                width: '100%',
                minHeight: 280,
                border: '1px solid rgba(139, 92, 246, 0.4)',
                borderRadius: 12,
                overflow: 'hidden',
                background: '#020617',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative'
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: 300, objectFit: 'cover', display: 'block' }}
              />
              <div className="qr-reticle" />
              <div className="qr-scan-line" />
              <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>
            <p style={{ textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
              {cameraStatus}
            </p>
          </div>
        )}

        {!cameraActive && selectedEventId && !processing && (
          <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleScanNext}>
              <RotateCcw size={15} /> Scan Next Ticket
            </button>
          </div>
        )}

        {processing && (
          <div className="qr-verifying-card">
            <div className="qr-spinner" />
            <div>
              <strong>Verifying QR Ticket...</strong>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Checking ticket authenticity and recording gate check-in.
              </div>
            </div>
          </div>
        )}

        {cameraError && <div className="alert alert-error">{cameraError}</div>}

        <form onSubmit={handleTicketIdSubmit}>
          <label className="form-label">
            <Hash size={14} style={{ verticalAlign: 'middle' }} /> Check-in by Ticket ID
          </label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              className="form-input"
              placeholder="Paste Ticket ID (e.g. 108742000000082001)..."
              value={ticketIdInput}
              onChange={(e) => setTicketIdInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!selectedEventId || !ticketIdInput.trim() || processing}
            >
              Check In
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="alert alert-success" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <CheckCircle2 size={22} />
          <div>
            <strong>Check-in Successful!</strong>
            <div>
              Participant: {result.participant?.name || 'Attendee'} ({result.participant?.email || ''})
            </div>
            <div>Ticket #{result.ticket?.ROWID} marked USED at {result.ticket?.checked_in_at}</div>
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <AlertTriangle size={22} />
          <div>
            <strong>Check-in Rejected:</strong> {error}
          </div>
        </div>
      )}
    </div>
  );
}

export default function QrScannerPage() {
  return (
    <ProtectedRoute allowedRoles={['STAFF', 'ADMIN']}>
      <Suspense fallback={<div className="card">Loading scanner...</div>}>
        <QrScannerContent />
      </Suspense>
    </ProtectedRoute>
  );
}
