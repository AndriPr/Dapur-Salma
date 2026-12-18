import React from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import {
  buildWhatsAppCustomerReplyUrl,
  formatDateTime,
  formatRp,
} from '../utils/format.js';

export default function ReceiptModal({ order, settings, onClose }) {
  if (!order) return null;

  const waUrl = buildWhatsAppCustomerReplyUrl(order, settings.store_name || 'dapyur.salma');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: '1.1rem' }}>Struk Transaksi</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="receipt-box printable-receipt">
          <div style={{ textAlign: 'center', marginBottom: 10 }}>
            <strong style={{ fontSize: '1rem' }}>{settings.store_name || 'dapyur.salma'}</strong>
            <div>{settings.store_handle || '@dapyursalma'}</div>
            <div>WA: {settings.whatsapp || '083191379568'}</div>
          </div>

          <div style={{ borderTop: '1px dashed #c8b8ad', borderBottom: '1px dashed #c8b8ad', padding: '6px 0', marginBottom: 8 }}>
            <div>No: #{order.order_code}</div>
            <div>Tgl: {formatDateTime(order.created_at)}</div>
            <div>Pelanggan: {order.customer_name}</div>
            <div>
              Sumber: {order.source === 'kasir' ? 'Kasir POS' : 'Order Online'} •{' '}
              {order.payment_method} ({order.payment_status === 'lunas' ? 'LUNAS' : 'BELUM BAYAR'})
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
            {(order.items || []).map((it, idx) => (
              <div key={idx}>
                <div>
                  {it.menu_name}
                  {it.variant ? ` (${it.variant})` : ''}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#555' }}>
                  <span>
                    {it.qty} x {formatRp(it.unit_price)}
                  </span>
                  <strong>{formatRp(it.line_total)}</strong>
                </div>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px dashed #c8b8ad', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span>{formatRp(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Diskon</span>
                <span>-{formatRp(order.discount)}</span>
              </div>
            )}
            {order.delivery_fee > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Ongkir</span>
                <span>{formatRp(order.delivery_fee)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '0.95rem', marginTop: 3 }}>
              <span>TOTAL</span>
              <span>{formatRp(order.total)}</span>
            </div>
            {order.payment_method === 'Tunai' && order.cash_received > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tunai</span>
                  <span>{formatRp(order.cash_received)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Kembali</span>
                  <span>{formatRp(order.change_amount)}</span>
                </div>
              </>
            )}
          </div>

          <div style={{ textAlign: 'center', marginTop: 12, fontSize: '0.75rem', color: '#666' }}>
            Terima kasih sudah jajan di {settings.store_name || 'dapyur.salma'}!
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => window.print()}
          >
            <Printer size={16} /> Cetak Struk
          </button>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-green"
              style={{ textDecoration: 'none' }}
            >
              <MessageCircle size={16} /> Kirim WA
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
