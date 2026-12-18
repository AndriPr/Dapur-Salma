import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Printer,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { api } from '../utils/api.js';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  buildWhatsAppCustomerReplyUrl,
  formatDateTime,
  formatRp,
} from '../utils/format.js';
import ReceiptModal from './ReceiptModal.jsx';

export default function OrderQueue({
  orders,
  settings,
  staffPin,
  onReloadOrders,
  onNotify,
}) {
  const [statusFilter, setStatusFilter] = useState('aktif');
  const [sourceFilter, setSourceFilter] = useState('semua');
  const [busyId, setBusyId] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      const srcOk = sourceFilter === 'semua' || o.source === sourceFilter;
      if (!srcOk) return false;
      if (statusFilter === 'aktif') {
        return ['baru', 'diproses', 'siap'].includes(o.order_status);
      }
      if (statusFilter === 'semua') return true;
      return o.order_status === statusFilter;
    });
  }, [orders, statusFilter, sourceFilter]);

  async function changeOrder(orderId, payload, message) {
    setBusyId(orderId);
    try {
      await api.updateOrder(orderId, payload, staffPin);
      onNotify(message);
      onReloadOrders();
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.35rem', color: 'var(--maroon)' }}>Antrean & Riwayat Pesanan</h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            Order customer masuk real-time. Tandai <strong>Lunas</strong> untuk mencatat ke Keuangan.
          </div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={onReloadOrders}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
        <div className="chip-row">
          {[
            { id: 'aktif', label: 'Antrean Aktif' },
            { id: 'baru', label: 'Baru Masuk' },
            { id: 'selesai', label: 'Selesai' },
            { id: 'dibatalkan', label: 'Dibatalkan' },
            { id: 'semua', label: 'Semua' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`chip ${statusFilter === tab.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="chip-row">
          {[
            { id: 'semua', label: 'Semua Sumber' },
            { id: 'customer', label: 'Order Customer Web' },
            { id: 'kasir', label: 'Input Kasir' },
          ].map((src) => (
            <button
              key={src.id}
              type="button"
              className={`chip ${sourceFilter === src.id ? 'active' : ''}`}
              onClick={() => setSourceFilter(src.id)}
            >
              {src.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
          Belum ada pesanan pada filter ini.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((order) => {
            const waUrl = buildWhatsAppCustomerReplyUrl(order, settings.store_name || 'dapyur.salma');
            const isBusy = busyId === order.id;

            return (
              <article key={order.id} className="card" style={{ padding: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.02rem', color: 'var(--maroon)' }}>
                        #{order.order_code}
                      </strong>
                      <span className={`badge ${order.source === 'customer' ? 'badge-purple' : 'badge-blue'}`}>
                        {order.source === 'customer' ? 'Customer Web' : 'Kasir POS'}
                      </span>
                      <span
                        className={`badge ${
                          ORDER_STATUS_META[order.order_status]?.color || 'badge-amber'
                        }`}
                      >
                        {ORDER_STATUS_META[order.order_status]?.label || order.order_status}
                      </span>
                      <span
                        className={`badge ${
                          PAYMENT_STATUS_META[order.payment_status]?.color || 'badge-amber'
                        }`}
                      >
                        {order.payment_method} •{' '}
                        {PAYMENT_STATUS_META[order.payment_status]?.label || order.payment_status}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 4 }}>
                      <strong>{order.customer_name}</strong>
                      {order.customer_phone ? ` • ${order.customer_phone}` : ''} •{' '}
                      {order.fulfillment_type === 'antar'
                        ? 'Diantar'
                        : order.fulfillment_type === 'ambil'
                          ? 'Ambil Sendiri'
                          : 'Di Tempat'}{' '}
                      • {formatDateTime(order.created_at)}
                    </div>
                    {order.delivery_address && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink)', marginTop: 3 }}>
                        Alamat: {order.delivery_address}
                      </div>
                    )}
                    {order.notes && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--maroon)', marginTop: 2 }}>
                        Catatan: {order.notes}
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--maroon)' }}>
                      {formatRp(order.total)}
                    </div>
                    {order.total_hpp > 0 && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                        Est. Modal: {formatRp(order.total_hpp)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Items */}
                <div
                  style={{
                    marginTop: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--cream)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  {(order.items || []).map((it) => (
                    <div
                      key={it.id}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem' }}
                    >
                      <span>
                        <strong>{it.qty}x</strong> {it.menu_name}
                        {it.variant ? ` (${it.variant})` : ''}
                        {it.item_note ? ` — "${it.item_note}"` : ''}
                      </span>
                      <span>{formatRp(it.line_total)}</span>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  {order.payment_status === 'belum_bayar' && order.order_status !== 'dibatalkan' && (
                    <button
                      type="button"
                      className="btn btn-green btn-sm"
                      disabled={isBusy}
                      onClick={() =>
                        changeOrder(
                          order.id,
                          { payment_status: 'lunas' },
                          `#${order.order_code} ditandai Lunas & tercatat di Keuangan`
                        )
                      }
                    >
                      <CheckCircle2 size={14} /> Tandai Lunas
                    </button>
                  )}

                  {order.order_status === 'baru' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() =>
                        changeOrder(
                          order.id,
                          { order_status: 'diproses' },
                          `#${order.order_code} sedang diproses`
                        )
                      }
                    >
                      Proses Pesanan
                    </button>
                  )}

                  {order.order_status === 'diproses' && (
                    <button
                      type="button"
                      className="btn btn-amber btn-sm"
                      disabled={isBusy}
                      onClick={() =>
                        changeOrder(
                          order.id,
                          { order_status: 'siap' },
                          `#${order.order_code} siap diambil/diantar`
                        )
                      }
                    >
                      Tandai Siap
                    </button>
                  )}

                  {(order.order_status === 'siap' || order.order_status === 'diproses') && (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      disabled={isBusy}
                      onClick={() =>
                        changeOrder(
                          order.id,
                          { order_status: 'selesai' },
                          `#${order.order_code} selesai`
                        )
                      }
                    >
                      Selesai
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setReceiptOrder(order)}
                  >
                    <Printer size={14} /> Struk
                  </button>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm"
                      style={{ textDecoration: 'none', color: 'var(--green)' }}
                    >
                      <MessageCircle size={14} /> WA Customer
                    </a>
                  )}

                  {order.order_status !== 'dibatalkan' && order.order_status !== 'selesai' && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={isBusy}
                      onClick={() => {
                        if (window.confirm(`Batalkan pesanan #${order.order_code}?`)) {
                          changeOrder(
                            order.id,
                            { order_status: 'dibatalkan' },
                            `#${order.order_code} dibatalkan`
                          );
                        }
                      }}
                    >
                      <XCircle size={14} /> Batal
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ReceiptModal
        order={receiptOrder}
        settings={settings}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
