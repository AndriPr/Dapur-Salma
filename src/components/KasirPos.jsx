import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../utils/api.js';
import { formatRp } from '../utils/format.js';
import QrisCard from './QrisCard.jsx';
import ReceiptModal from './ReceiptModal.jsx';

export default function KasirPos({
  menus,
  settings,
  staffPin,
  onOrderCreated,
  onNotify,
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [cart, setCart] = useState([]);
  const [variantModalMenu, setVariantModalMenu] = useState(null);

  // Payment & order details
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('tempat');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [paymentStatus, setPaymentStatus] = useState('lunas');
  const [orderStatus, setOrderStatus] = useState('selesai');
  const [discount, setDiscount] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [showPosQris, setShowPosQris] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(menus.map((m) => m.category).filter(Boolean));
    return ['Semua', ...set];
  }, [menus]);

  const filteredMenus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menus.filter((m) => {
      const catOk = category === 'Semua' || m.category === category;
      const qOk = !q || m.name.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [menus, search, category]);

  const subtotal = useMemo(
    () => cart.reduce((acc, it) => acc + it.price * it.qty, 0),
    [cart]
  );
  const discNum = Math.min(subtotal, Math.max(0, Math.round(Number(discount) || 0)));
  const feeNum = Math.max(0, Math.round(Number(deliveryFee) || 0));
  const total = Math.max(0, subtotal - discNum + feeNum);
  const cashNum = Number(cashReceived) || 0;
  const change = paymentMethod === 'Tunai' && cashNum >= total ? cashNum - total : 0;

  function addItem(menu, variant = '') {
    if (!menu.is_available) {
      onNotify(`"${menu.name}" ditandai habis.`);
      return;
    }
    const key = `${menu.id}::${variant}`;
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          menu_id: menu.id,
          name: menu.name,
          price: menu.price,
          variant,
          qty: 1,
        },
      ];
    });
  }

  function handleMenuClick(menu) {
    if (menu.stock !== null && menu.stock <= 0) {
      onNotify(`Stok "${menu.name}" habis.`);
      return;
    }
    if (menu.variants && menu.variants.length > 1) {
      setVariantModalMenu(menu);
    } else {
      addItem(menu, menu.variants?.[0] || '');
    }
  }

  function updateQty(key, delta) {
    setCart((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  }

  async function handleSubmitOrder(e) {
    e.preventDefault();
    if (cart.length === 0) {
      onNotify('Pilih minimal 1 menu terlebih dahulu.');
      return;
    }
    if (paymentMethod === 'Tunai' && paymentStatus === 'lunas' && cashReceived !== '' && cashNum < total) {
      onNotify('Uang tunai diterima masih kurang dari total.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.createOrder(
        {
          source: 'kasir',
          customer_name: customerName.trim() || 'Pelanggan Umum',
          customer_phone: customerPhone.trim(),
          fulfillment_type: fulfillmentType,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          order_status: orderStatus,
          discount: discNum,
          delivery_fee: feeNum,
          cash_received:
            paymentMethod === 'Tunai' && paymentStatus === 'lunas'
              ? cashReceived === ''
                ? total
                : cashNum
              : 0,
          notes: notes.trim(),
          items: cart.map((it) => ({
            menu_id: it.menu_id,
            variant: it.variant,
            qty: it.qty,
          })),
        },
        staffPin
      );
      setReceiptOrder(res.order);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscount('');
      setDeliveryFee('');
      setCashReceived('');
      setNotes('');
      onOrderCreated();
      onNotify(`Transaksi #${res.order.order_code} tersimpan ke database!`);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="container">
      <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', color: 'var(--maroon)' }}>Kasir POS</h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            Transaksi lunas otomatis tercatat di Pemasukan & Modal (HPP) Keuangan.
          </div>
        </div>
      </div>

      <div className="pos-layout">
        {/* Left: Menu Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
              }}
            />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Cari menu di kasir..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="chip-row">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))',
              gap: 10,
            }}
          >
            {filteredMenus.map((menu) => {
              const disabled = !menu.is_available || (menu.stock !== null && menu.stock <= 0);
              return (
                <button
                  key={menu.id}
                  type="button"
                  className="card"
                  disabled={disabled}
                  onClick={() => handleMenuClick(menu)}
                  style={{
                    textAlign: 'left',
                    padding: 0,
                    overflow: 'hidden',
                    opacity: disabled ? 0.5 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div style={{ aspectRatio: '4 / 3', width: '100%', background: '#f5ebe1', position: 'relative' }}>
                    <img
                      src={menu.image_url || '/images/logo.jpg'}
                      alt={menu.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    {menu.stock !== null && (
                      <span className="stock-badge" style={{ fontSize: '0.68rem' }}>
                        Stok {menu.stock}
                      </span>
                    )}
                  </div>
                  <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', lineHeight: 1.2 }}>
                      {menu.name}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--maroon)', marginTop: 'auto' }}>
                      {formatRp(menu.price)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active Cart & Payment */}
        <form
          onSubmit={handleSubmitOrder}
          className="card"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShoppingCart size={18} color="var(--maroon)" />
              <h3 style={{ fontSize: '1.08rem' }}>Struk Pesanan</h3>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setCart([])}
              >
                Kosongkan
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div
              style={{
                padding: '22px 12px',
                textAlign: 'center',
                color: 'var(--muted)',
                fontSize: '0.85rem',
                background: 'var(--cream)',
                borderRadius: 12,
                border: '1px dashed var(--border)',
              }}
            >
              Tap menu di samping untuk memasukkan ke kasir
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {cart.map((it) => (
                <div
                  key={it.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '8px 10px',
                    background: 'var(--cream)',
                    borderRadius: 10,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{it.name}</div>
                    {it.variant && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{it.variant}</div>
                    )}
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--maroon)' }}>
                      {formatRp(it.price * it.qty)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => updateQty(it.key, -1)}
                    >
                      {it.qty === 1 ? <Trash2 size={13} /> : <Minus size={13} />}
                    </button>
                    <strong style={{ minWidth: 20, textAlign: 'center', fontSize: '0.86rem' }}>
                      {it.qty}
                    </strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => updateQty(it.key, 1)}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="label" htmlFor="pos-cust">
                Nama Pelanggan
              </label>
              <input
                id="pos-cust"
                className="input"
                placeholder="Pelanggan Umum"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="pos-wa">
                No. WA (opsional)
              </label>
              <input
                id="pos-wa"
                className="input"
                placeholder="08..."
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="label" htmlFor="pos-disc">
                Diskon (Rp)
              </label>
              <input
                id="pos-disc"
                type="number"
                min="0"
                className="input"
                placeholder="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="pos-fee">
                Ongkir / Tambahan (Rp)
              </label>
              <input
                id="pos-fee"
                type="number"
                min="0"
                className="input"
                placeholder="0"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="label" htmlFor="pos-fulfillment">
                Layanan
              </label>
              <select
                id="pos-fulfillment"
                className="select"
                value={fulfillmentType}
                onChange={(e) => setFulfillmentType(e.target.value)}
              >
                <option value="tempat">Langsung / Di Tempat</option>
                <option value="ambil">Ambil Sendiri</option>
                <option value="antar">Diantar</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="pos-order-status">
                Status Dapur
              </label>
              <select
                id="pos-order-status"
                className="select"
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
              >
                <option value="selesai">Selesai Langsung</option>
                <option value="diproses">Diproses (Antrean)</option>
              </select>
            </div>
          </div>

          <div>
            <span className="label">Metode & Status Pembayaran</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {['Tunai', 'QRIS', 'Transfer'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip ${paymentMethod === m ? 'active' : ''}`}
                  onClick={() => setPaymentMethod(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'lunas', label: 'Lunas (Masuk Keuangan)' },
                { id: 'belum_bayar', label: 'Bayar Nanti' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chip ${paymentStatus === s.id ? 'active' : ''}`}
                  onClick={() => setPaymentStatus(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'QRIS' && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => setShowPosQris(true)}
            >
              <QrCode size={16} /> Tampilkan QRIS Customer ({formatRp(total)})
            </button>
          )}

          {paymentMethod === 'Tunai' && paymentStatus === 'lunas' && (
            <div
              style={{
                padding: 10,
                borderRadius: 12,
                background: 'var(--amber-soft)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <label htmlFor="pos-cash" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Uang Diterima (Rp)
                </label>
                <input
                  id="pos-cash"
                  type="number"
                  min="0"
                  className="input"
                  style={{ width: 140, padding: '6px 10px' }}
                  placeholder={String(total)}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setCashReceived(String(total))}
                >
                  Uang Pas
                </button>
                {[20000, 50000, 100000].map((nom) => (
                  <button
                    key={nom}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setCashReceived(String(nom))}
                  >
                    {nom / 1000}rb
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 800 }}>
                <span>Kembalian</span>
                <span style={{ color: 'var(--green)' }}>{formatRp(change)}</span>
              </div>
            </div>
          )}

          <input
            className="input"
            placeholder="Catatan transaksi (opsional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div
            style={{
              borderTop: '1px solid var(--border)',
              paddingTop: 10,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>Total Tagihan</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--maroon)' }}>
                {formatRp(total)}
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving || cart.length === 0}>
              <Banknote size={18} />
              {saving ? 'Menyimpan...' : 'Simpan & Struk'}
            </button>
          </div>
        </form>
      </div>

      {/* Variant Quick Picker */}
      {variantModalMenu && (
        <div className="modal-backdrop" onClick={() => setVariantModalMenu(null)}>
          <div className="modal-sheet" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.08rem' }}>Pilih Varian: {variantModalMenu.name}</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setVariantModalMenu(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              {variantModalMenu.variants.map((v) => (
                <button
                  key={v}
                  type="button"
                  className="btn btn-outline"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    addItem(variantModalMenu, v);
                    setVariantModalMenu(null);
                  }}
                >
                  <span>{v}</span>
                  <CheckCircle2 size={16} color="var(--maroon)" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showPosQris && (
        <div className="modal-backdrop" onClick={() => setShowPosQris(false)}>
          <div className="modal-sheet" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--maroon)' }}>Scan QRIS Pembayaran</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowPosQris(false)}
              >
                <X size={16} />
              </button>
            </div>
            <QrisCard settings={settings} amount={total} />
          </div>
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
