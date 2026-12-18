import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../utils/api.js';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  buildWhatsAppDraftUrl,
  buildWhatsAppOrderUrl,
  formatDateTime,
  formatRp,
} from '../utils/format.js';
import QrisCard from './QrisCard.jsx';

export default function CustomerStore({
  menus,
  settings,
  canInstallPwa,
  onInstallPwa,
  onNotify,
}) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [cart, setCart] = useState([]);
  const [pickerMenu, setPickerMenu] = useState(null);
  const [pickerVariant, setPickerVariant] = useState('');
  const [pickerQty, setPickerQty] = useState(1);
  const [pickerNote, setPickerNote] = useState('');
  const [showCheckout, setShowCheckout] = useState(false);

  // Checkout form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('ambil');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [orderNotes, setOrderNotes] = useState('');
  const [autoOpenWa, setAutoOpenWa] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Tracking
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [trackCodeInput, setTrackCodeInput] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  const isStoreOpen = settings.is_open !== '0';

  const categories = useMemo(() => {
    const cats = new Set(menus.map((m) => m.category).filter(Boolean));
    return ['Semua', ...cats];
  }, [menus]);

  const filteredMenus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menus.filter((m) => {
      const catMatch = selectedCategory === 'Semua' || m.category === selectedCategory;
      const qMatch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [menus, search, selectedCategory]);

  const cartStats = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const item of cart) {
      count += item.qty;
      total += item.price * item.qty;
    }
    return { count, total };
  }, [cart]);

  // Restore last order code if saved
  useEffect(() => {
    const lastCode = localStorage.getItem('dapyur_last_order');
    if (lastCode) {
      setTrackCodeInput(lastCode);
    }
  }, []);

  // Subscribe to SSE updates while tracking an order
  useEffect(() => {
    if (!showTrackModal || !trackedOrder?.order_code) return;
    const es = new EventSource(
      `/api/events?track=${encodeURIComponent(trackedOrder.order_code)}`
    );
    es.addEventListener('order_updated', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        setTrackedOrder((prev) =>
          prev && prev.order_code === data.order_code
            ? {
                ...prev,
                order_status: data.order_status,
                payment_status: data.payment_status,
                updated_at: data.updated_at,
              }
            : prev
        );
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [showTrackModal, trackedOrder?.order_code]);

  function openPicker(menu) {
    if (!isStoreOpen) {
      onNotify('Toko sedang tutup sementara, silakan hubungi WhatsApp kami.');
      return;
    }
    setPickerMenu(menu);
    setPickerVariant(menu.variants?.[0] || '');
    setPickerQty(1);
    setPickerNote('');
  }

  function addToCartFromPicker() {
    if (!pickerMenu) return;
    const key = `${pickerMenu.id}::${pickerVariant}::${pickerNote.trim()}`;
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + pickerQty };
        return next;
      }
      return [
        ...prev,
        {
          key,
          menu_id: pickerMenu.id,
          name: pickerMenu.name,
          price: pickerMenu.price,
          image_url: pickerMenu.image_url,
          variant: pickerVariant,
          item_note: pickerNote.trim(),
          qty: pickerQty,
        },
      ];
    });
    onNotify(`${pickerMenu.name} ditambahkan ke keranjang`);
    setPickerMenu(null);
  }

  function updateCartQty(key, delta) {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    );
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await api.createOrder({
        source: 'customer',
        customer_name: customerName,
        customer_phone: customerPhone,
        fulfillment_type: fulfillmentType,
        delivery_address: fulfillmentType === 'antar' ? deliveryAddress : '',
        payment_method: paymentMethod,
        notes: orderNotes,
        items: cart.map((c) => ({
          menu_id: c.menu_id,
          variant: c.variant,
          qty: c.qty,
          item_note: c.item_note,
        })),
      });
      localStorage.setItem('dapyur_last_order', res.order.order_code);
      setTrackedOrder(res.order);
      setTrackCodeInput(res.order.order_code);
      setCart([]);
      setShowCheckout(false);
      setShowTrackModal(true);
      onNotify(`Pesanan #${res.order.order_code} berhasil dibuat!`);
      if (autoOpenWa) {
        const waUrl = buildWhatsAppOrderUrl(settings.whatsapp, res.order);
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      onNotify(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookupOrder(e) {
    if (e) e.preventDefault();
    const code = trackCodeInput.trim().toUpperCase();
    if (!code) return;
    setTrackLoading(true);
    try {
      const res = await api.trackOrder(code);
      setTrackedOrder(res.order);
      localStorage.setItem('dapyur_last_order', res.order.order_code);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setTrackLoading(false);
    }
  }

  const igHandleClean = (settings.store_handle || '@dapyursalma').replace(/^@/, '');

  const draftWaUrl = useMemo(
    () =>
      buildWhatsAppDraftUrl(settings.whatsapp, {
        customerName,
        customerPhone,
        fulfillmentType,
        deliveryAddress,
        paymentMethod,
        notes: orderNotes,
        cart,
        total: cartStats.total,
      }),
    [
      settings.whatsapp,
      customerName,
      customerPhone,
      fulfillmentType,
      deliveryAddress,
      paymentMethod,
      orderNotes,
      cart,
      cartStats.total,
    ]
  );

  return (
    <div className="container">
      {/* Hero Banner */}
      <section className="hero-card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="hero-tag">
              <Sparkles size={13} /> {settings.store_handle || '@dapyursalma'}
            </span>
            <span
              className="hero-tag"
              style={{
                background: isStoreOpen ? 'rgba(21,128,61,0.35)' : 'rgba(185,28,28,0.45)',
              }}
            >
              {isStoreOpen ? '● Buka • Siap Order' : '● Tutup Sementara'}
            </span>
          </div>
          <h1 style={{ fontSize: '1.65rem', lineHeight: 1.15 }}>
            {settings.store_name || 'dapyur.salma'}
          </h1>
          <p style={{ margin: 0, opacity: 0.94, fontSize: '0.92rem' }}>
            {settings.tagline || 'Pasangan Sempurna untuk Camilan Anda'}
          </p>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: '#fff', color: 'var(--maroon)' }}
            onClick={() => {
              setShowTrackModal(true);
              if (trackCodeInput && !trackedOrder) {
                handleLookupOrder();
              }
            }}
          >
            <Clock size={15} /> Lacak Pesanan
          </button>
          <a
            href={`https://www.instagram.com/${igHandleClean}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm"
            style={{
              background: 'rgba(255,255,255,0.18)',
              color: '#fff',
              textDecoration: 'none',
            }}
          >
            <Instagram size={15} /> Instagram
          </a>
          {canInstallPwa && (
            <button
              type="button"
              className="btn btn-sm btn-amber"
              onClick={onInstallPwa}
            >
              <Smartphone size={15} /> Install App HP
            </button>
          )}
        </div>
      </section>

      {/* Search & Category Chips */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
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
            placeholder="Cari cireng, pisang kembung, kimbab, bolu..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="chip-row">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Grid */}
      {filteredMenus.length === 0 ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>
          Menu tidak ditemukan. Coba kata kunci atau kategori lain.
        </div>
      ) : (
        <div className="menu-grid">
          {filteredMenus.map((menu) => {
            const soldOut = menu.stock !== null && menu.stock <= 0;
            return (
              <article key={menu.id} className="card menu-card">
                <div className="menu-img-wrap">
                  <img
                    src={menu.image_url || '/images/logo.jpg'}
                    alt={menu.name}
                    className="menu-img"
                    loading="lazy"
                  />
                  {menu.is_best_seller && <span className="best-badge">★ Best Seller</span>}
                  {menu.stock !== null && (
                    <span className="stock-badge">
                      {soldOut ? 'Stok Habis' : `Stok: ${menu.stock}`}
                    </span>
                  )}
                </div>

                <div className="menu-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--amber)' }}>
                      {menu.category}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.03rem', lineHeight: 1.25 }}>{menu.name}</h3>

                  {menu.description && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.82rem',
                        color: 'var(--muted)',
                        flex: 1,
                      }}
                    >
                      {menu.description}
                    </p>
                  )}

                  {menu.variants?.length > 0 && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                      Varian: {menu.variants.join(', ')}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      marginTop: 4,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div className="menu-price">{formatRp(menu.price)}</div>
                      {menu.price_note && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--muted)' }}>
                          {menu.price_note}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={soldOut || !isStoreOpen}
                      onClick={() => openPicker(menu)}
                    >
                      <Plus size={15} /> {soldOut ? 'Habis' : 'Pesan'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartStats.count > 0 && (
        <div
          className="floating-cart-bar"
          role="button"
          tabIndex={0}
          onClick={() => setShowCheckout(true)}
          onKeyDown={(e) => e.key === 'Enter' && setShowCheckout(true)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShoppingBag size={20} />
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                {cartStats.count} item di keranjang
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 800 }}>{formatRp(cartStats.total)}</div>
            </div>
          </div>
          <span
            style={{
              background: '#fff',
              color: 'var(--maroon)',
              padding: '7px 14px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 800,
            }}
          >
            Checkout →
          </span>
        </div>
      )}

      {/* Variant & Qty Picker Modal */}
      {pickerMenu && (
        <div className="modal-backdrop" onClick={() => setPickerMenu(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10 }}>
              <div>
                <h3 style={{ fontSize: '1.15rem' }}>{pickerMenu.name}</h3>
                <div className="menu-price">{formatRp(pickerMenu.price)}</div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setPickerMenu(null)}
              >
                <X size={16} />
              </button>
            </div>

            {pickerMenu.variants?.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <span className="label">Pilih Varian</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {pickerMenu.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`chip ${pickerVariant === v ? 'active' : ''}`}
                      onClick={() => setPickerVariant(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: 14 }}>
              <label className="label" htmlFor="picker-note">
                Catatan Khusus (opsional)
              </label>
              <input
                id="picker-note"
                className="input"
                placeholder="Contoh: sambal dipisah, tidak pakai mayo, goreng garing"
                value={pickerNote}
                onChange={(e) => setPickerNote(e.target.value)}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 18,
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setPickerQty((q) => Math.max(1, q - 1))}
                >
                  <Minus size={16} />
                </button>
                <strong style={{ minWidth: 28, textAlign: 'center', fontSize: '1.05rem' }}>
                  {pickerQty}
                </strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setPickerQty((q) => q + 1)}
                >
                  <Plus size={16} />
                </button>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={addToCartFromPicker}
              >
                Tambah • {formatRp(pickerMenu.price * pickerQty)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Drawer / Modal */}
      {showCheckout && (
        <div className="modal-backdrop" onClick={() => setShowCheckout(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.2rem' }}>Keranjang & Checkout</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowCheckout(false)}
              >
                <X size={16} />
              </button>
            </div>

            {/* Cart Items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              {cart.map((item) => (
                <div
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.name}</div>
                    {item.variant && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        Varian: {item.variant}
                      </div>
                    )}
                    {item.item_note && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--maroon)' }}>
                        Catatan: {item.item_note}
                      </div>
                    )}
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--maroon)', marginTop: 2 }}>
                      {formatRp(item.price * item.qty)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: '5px 8px' }}
                      onClick={() => updateCartQty(item.key, -1)}
                    >
                      {item.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                    </button>
                    <strong style={{ minWidth: 20, textAlign: 'center', fontSize: '0.9rem' }}>
                      {item.qty}
                    </strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ padding: '5px 8px' }}
                      onClick={() => updateCartQty(item.key, 1)}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Customer Details Form */}
            <form
              onSubmit={handleCheckoutSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}
            >
              <div>
                <label className="label" htmlFor="cust-name">
                  Nama Pemesan *
                </label>
                <input
                  id="cust-name"
                  className="input"
                  required
                  placeholder="Nama lengkap / panggilan"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>

              <div>
                <label className="label" htmlFor="cust-wa">
                  Nomor WhatsApp *
                </label>
                <input
                  id="cust-wa"
                  className="input"
                  type="tel"
                  required
                  placeholder="08xxxxxxxxxx"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>

              <div>
                <span className="label">Pengambilan / Pengantaran</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    { id: 'ambil', label: 'Ambil Sendiri' },
                    { id: 'antar', label: 'Diantar (COD/Kurir)' },
                    { id: 'tempat', label: 'Makan di Tempat' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`chip ${fulfillmentType === opt.id ? 'active' : ''}`}
                      onClick={() => setFulfillmentType(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {fulfillmentType === 'antar' && (
                <div>
                  <label className="label" htmlFor="cust-addr">
                    Alamat Pengantaran *
                  </label>
                  <textarea
                    id="cust-addr"
                    className="textarea"
                    rows={2}
                    required
                    placeholder="Tulis alamat lengkap + patokan"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                  />
                </div>
              )}

              <div>
                <span className="label">Metode Pembayaran</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {['QRIS', 'Transfer', 'Tunai'].map((m) => (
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
                {paymentMethod === 'QRIS' && (
                  <QrisCard
                    settings={settings}
                    amount={cartStats.total}
                    waUrl={draftWaUrl}
                    compact
                  />
                )}
                {paymentMethod === 'Transfer' && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: 10,
                      borderRadius: 10,
                      background: 'var(--amber-soft)',
                      fontSize: '0.78rem',
                      color: '#7c3f02',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div>Silakan transfer ke rekening di bawah, lalu konfirmasi via WhatsApp {settings.whatsapp || '083191379568'}.</div>
                    {settings.bank_info && (
                      <div style={{ fontWeight: 700 }}>{settings.bank_info}</div>
                    )}
                    <a
                      href={draftWaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-green btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <MessageCircle size={15} /> Kirim Rekap & Bukti via WhatsApp ({settings.whatsapp || '083191379568'})
                      <ExternalLink size={13} />
                    </a>
                  </div>
                )}
              </div>

              <div>
                <label className="label" htmlFor="cust-notes">
                  Catatan Pesanan (opsional)
                </label>
                <input
                  id="cust-notes"
                  className="input"
                  placeholder="Contoh: diambil jam 4 sore"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                />
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--green-soft)',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoOpenWa}
                  onChange={(e) => setAutoOpenWa(e.target.checked)}
                />
                Otomatis buka chat WhatsApp dengan rekapan pesanan setelah klik Buat Pesanan
              </label>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Total Pembayaran</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--maroon)' }}>
                    {formatRp(cartStats.total)}
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting
                    ? 'Mengirim...'
                    : autoOpenWa
                      ? 'Buat Pesanan & Chat WA'
                      : 'Buat Pesanan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Status Tracker Modal */}
      {showTrackModal && (
        <div className="modal-backdrop" onClick={() => setShowTrackModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.15rem' }}>Status & Konfirmasi Pesanan</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowTrackModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleLookupOrder} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                className="input"
                placeholder="Masukkan kode order (cth: DS-261219-001)"
                value={trackCodeInput}
                onChange={(e) => setTrackCodeInput(e.target.value)}
              />
              <button type="submit" className="btn btn-soft btn-sm" disabled={trackLoading}>
                {trackLoading ? '...' : 'Cek'}
              </button>
            </form>

            {trackedOrder && (
              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: 'var(--cream)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Kode Pesanan</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--maroon)' }}>
                        #{trackedOrder.order_code}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <span
                        className={`badge ${
                          ORDER_STATUS_META[trackedOrder.order_status]?.color || 'badge-amber'
                        }`}
                      >
                        {ORDER_STATUS_META[trackedOrder.order_status]?.label || trackedOrder.order_status}
                      </span>
                      <span
                        className={`badge ${
                          PAYMENT_STATUS_META[trackedOrder.payment_status]?.color || 'badge-amber'
                        }`}
                      >
                        {PAYMENT_STATUS_META[trackedOrder.payment_status]?.label ||
                          trackedOrder.payment_status}
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 6 }}>
                    Pemesan: <strong>{trackedOrder.customer_name}</strong> •{' '}
                    {formatDateTime(trackedOrder.created_at)}
                  </div>

                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: '1px dashed var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    {(trackedOrder.items || []).map((it, idx) => (
                      <div
                        key={idx}
                        style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}
                      >
                        <span>
                          {it.qty}x {it.menu_name}
                          {it.variant ? ` (${it.variant})` : ''}
                        </span>
                        <strong>{formatRp(it.line_total)}</strong>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 800,
                      color: 'var(--maroon)',
                    }}
                  >
                    <span>Total ({trackedOrder.payment_method})</span>
                    <span>{formatRp(trackedOrder.total)}</span>
                  </div>
                </div>

                {trackedOrder.payment_method === 'QRIS' &&
                  trackedOrder.payment_status !== 'lunas' &&
                  trackedOrder.order_status !== 'dibatalkan' && (
                    <QrisCard
                      settings={settings}
                      amount={trackedOrder.total}
                      waUrl={buildWhatsAppOrderUrl(settings.whatsapp, trackedOrder)}
                      compact
                      showWaButton={false}
                    />
                  )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.8rem',
                    color: 'var(--green)',
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Pesanan otomatis masuk ke sistem kasir & database toko secara real-time.</span>
                </div>

                <a
                  href={buildWhatsAppOrderUrl(settings.whatsapp, trackedOrder)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-green"
                  style={{ textDecoration: 'none' }}
                >
                  <MessageCircle size={18} />
                  Konfirmasi / Kirim Bukti ke WhatsApp {settings.whatsapp}
                  <ExternalLink size={15} />
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer Info */}
      <footer
        style={{
          marginTop: 28,
          padding: '16px 4px',
          textAlign: 'center',
          fontSize: '0.8rem',
          color: 'var(--muted)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MapPin size={14} /> {settings.store_address || 'dapyur.salma Homemade Kitchen'}
        </div>
        <div>
          Order & Info: WhatsApp <strong>{settings.whatsapp || '083191379568'}</strong> •{' '}
          {settings.store_handle || '@dapyursalma'}
        </div>
      </footer>
    </div>
  );
}
