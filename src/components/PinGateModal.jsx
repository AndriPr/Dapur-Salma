import React, { useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { api } from '../utils/api.js';

export default function PinGateModal({ onUnlocked, onBackToStore }) {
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
      setError(err.message || 'Password / PIN salah');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 420, paddingTop: 28 }}>
      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'var(--maroon-soft)',
              color: 'var(--maroon)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={20} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', color: 'var(--maroon)' }}>Login Admin & Kasir</h2>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
              Portal pengelola dapyur.salma
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div>
            <label className="label" htmlFor="staff-pin-input">
              Masukkan Password / PIN Kasir
            </label>
            <input
              id="staff-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              className="input"
              style={{ fontSize: '1.25rem', letterSpacing: '0.35em', textAlign: 'center' }}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>

          {error && (
            <div style={{ color: 'var(--red)', fontSize: '0.82rem', fontWeight: 700 }}>{error}</div>
          )}

          <button type="submit" className="btn btn-primary" disabled={checking}>
            {checking ? 'Memeriksa...' : 'Masuk Kasir & Keuangan'}
          </button>

          {onBackToStore && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onBackToStore}
            >
              <ArrowLeft size={15} /> Kembali ke Halaman Order Customer
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
