import React, { useState } from 'react';
import { Download, ExternalLink, Maximize2, MessageCircle, X } from 'lucide-react';
import { buildWhatsAppChatUrl, formatRp } from '../utils/format.js';

export default function QrisCard({
  settings,
  amount,
  waUrl,
  compact = false,
  showWaButton = true,
}) {
  const [zoomed, setZoomed] = useState(false);
  const qrisSrc = settings?.qris_image_url || '/images/qris-dapyursalma.jpg';
  const waNumber = settings?.whatsapp || '083191379568';
  const targetWaUrl =
    waUrl ||
    buildWhatsAppChatUrl(
      waNumber,
      `Halo dapyur.salma! Saya sudah melakukan pembayaran QRIS${
        amount > 0 ? ` sebesar ${formatRp(amount)}` : ''
      }. Berikut bukti pembayarannya:`
    );

  return (
    <>
      <div
        style={{
          marginTop: 8,
          padding: 12,
          borderRadius: 12,
          background: 'var(--amber-soft)',
          border: '1px solid #f5d8a8',
          color: '#7c3f02',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
          {settings?.qris_note ||
            `Scan QRIS DAPYURSALMA di bawah ini, lalu kirim bukti pembayaran via WhatsApp ${waNumber}.`}
        </div>

        {amount > 0 && (
          <div
            style={{
              background: '#fff',
              color: 'var(--maroon)',
              padding: '4px 12px',
              borderRadius: 999,
              fontSize: '0.86rem',
              fontWeight: 800,
              border: '1px solid var(--border)',
            }}
          >
            Total Bayar: {formatRp(amount)}
          </div>
        )}

        <img
          src={qrisSrc}
          alt="QRIS Pembayaran DAPYURSALMA"
          onClick={() => setZoomed(true)}
          style={{
            width: '100%',
            maxWidth: compact ? 200 : 250,
            borderRadius: 12,
            border: '1px solid var(--border)',
            background: '#fff',
            cursor: 'zoom-in',
            boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
          }}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setZoomed(true)}
          >
            <Maximize2 size={14} /> Perbesar QRIS
          </button>
          <a
            href={qrisSrc}
            download="QRIS-DAPYURSALMA.jpg"
            className="btn btn-primary btn-sm"
            style={{ textDecoration: 'none' }}
          >
            <Download size={14} /> Simpan QRIS
          </a>
        </div>

        {showWaButton && (
          <a
            href={targetWaUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-green btn-sm"
            style={{ textDecoration: 'none', width: '100%' }}
          >
            <MessageCircle size={15} /> Kirim Rekap & Bukti via WhatsApp ({waNumber})
            <ExternalLink size={13} />
          </a>
        )}
      </div>

      {zoomed && (
        <div className="modal-backdrop" onClick={() => setZoomed(false)} style={{ zIndex: 90 }}>
          <div
            className="modal-sheet"
            style={{ maxWidth: 440, textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ fontSize: '1.08rem', color: 'var(--maroon)' }}>QRIS DAPYURSALMA</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setZoomed(false)}
              >
                <X size={16} />
              </button>
            </div>
            {amount > 0 && (
              <div style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--maroon)', marginBottom: 10 }}>
                Total: {formatRp(amount)}
              </div>
            )}
            <img
              src={qrisSrc}
              alt="QRIS DAPYURSALMA Full"
              style={{ width: '100%', maxWidth: 360, borderRadius: 14, border: '1px solid var(--border)' }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              <a
                href={qrisSrc}
                download="QRIS-DAPYURSALMA.jpg"
                className="btn btn-primary"
                style={{ textDecoration: 'none', width: '100%' }}
              >
                <Download size={16} /> Download Gambar QRIS
              </a>
              {showWaButton && (
                <a
                  href={targetWaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-green"
                  style={{ textDecoration: 'none', width: '100%' }}
                >
                  <MessageCircle size={16} /> Kirim Bukti ke WhatsApp {waNumber}
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
