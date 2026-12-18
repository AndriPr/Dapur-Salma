import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { api } from '../utils/api.js';

export default function PinGateModal({ onClose, onUnlocked }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!pin.trim()) return;
    setChecking(true);
    setError('');
    try {
      await api.verifyPin(pin.trim());
      onUnlocked(pin.trim());
    } catch (err) {
      setError(err.message || 'PIN salah');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'var(--maroon-soft)',
                color: 'var(--maroon)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Lock size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.08rem' }}>Masuk Mode Kasir & Owner</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                Khusus pengelola dapyur.salma
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label" htmlFor="staff-pin-input">
              Masukkan PIN Kasir
            </label>
            <input
              id="staff-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              className="input"
              style={{ fontSize: '1.2rem', letterSpacing: '0.3em', textAlign: 'center' }}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>

          {error && (
            <div style={{ color: 'var(--red)', fontSize: '0.82rem', fontWeight: 700 }}>{error}</div>
          )}

          <div
            style={{
              fontSize: '0.76rem',
              color: 'var(--muted)',
              background: 'var(--cream)',
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid var(--border)',
            }}
          >
            PIN awal default: <strong>1234</strong> (dapat diganti kapan saja di tab <em>Kelola</em>).
          </div>

          <button type="submit" className="btn btn-primary" disabled={checking}>
            {checking ? 'Memeriksa...' : 'Buka Kasir & Keuangan'}
          </button>
        </form>
      </div>
    </div>
  );
}
