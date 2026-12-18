import React, { useEffect, useState } from 'react';
import {
  Copy,
  Edit3,
  Plus,
  QrCode,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../utils/api.js';
import { formatRp } from '../utils/format.js';

const PRESET_IMAGES = [
  { label: 'Cireng', url: '/images/menu-cireng.jpg' },
  { label: 'Pisang Kembung', url: '/images/menu-pismbung.jpg' },
  { label: 'Kimbab', url: '/images/menu-kimbab.jpg' },
  { label: 'Bolu Pisang', url: '/images/menu-bolu.jpg' },
  { label: 'Logo Toko', url: '/images/logo.jpg' },
];

const EMPTY_MENU = {
  id: null,
  name: '',
  category: 'Cireng & Gurih',
  description: '',
  price: '',
  cost_price: '',
  price_note: '',
  image_url: '/images/logo.jpg',
  variantsText: '',
  stock: '',
  is_best_seller: false,
  is_available: true,
};

export default function AdminMenuSettings({
  staffPin,
  dbDriver,
  onMenusUpdated,
  onSettingsUpdated,
  onPinChanged,
  onNotify,
}) {
  const [subTab, setSubTab] = useState('menus');
  const [menus, setMenus] = useState([]);
  const [menuForm, setMenuForm] = useState(null);
  const [savingMenu, setSavingMenu] = useState(false);

  const [settingsForm, setSettingsForm] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [shareInfo, setShareInfo] = useState(null);

  async function loadAll() {
    try {
      const [menuRes, setRes, shareRes] = await Promise.all([
        api.getAllMenus(staffPin),
        api.getSettings(staffPin),
        api.getShareInfo(staffPin),
      ]);
      setMenus(menuRes.menus || []);
      setSettingsForm(setRes.settings || {});
      setShareInfo(shareRes);
    } catch (err) {
      onNotify(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [staffPin]);

  function openEditMenu(menu) {
    setMenuForm({
      id: menu.id,
      name: menu.name,
      category: menu.category,
      description: menu.description || '',
      price: String(menu.price),
      cost_price: String(menu.cost_price || 0),
      price_note: menu.price_note || '',
      image_url: menu.image_url || '/images/logo.jpg',
      variantsText: (menu.variants || []).join(', '),
      stock: menu.stock === null || menu.stock === undefined ? '' : String(menu.stock),
      is_best_seller: Boolean(menu.is_best_seller),
      is_available: Boolean(menu.is_available),
    });
  }

  async function handleSaveMenu(e) {
    e.preventDefault();
    setSavingMenu(true);
    try {
      const payload = {
        name: menuForm.name,
        category: menuForm.category,
        description: menuForm.description,
        price: Number(menuForm.price) || 0,
        cost_price: Number(menuForm.cost_price) || 0,
        price_note: menuForm.price_note,
        image_url: menuForm.image_url,
        variants: menuForm.variantsText
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        stock: menuForm.stock === '' ? null : Number(menuForm.stock),
        is_best_seller: menuForm.is_best_seller,
        is_available: menuForm.is_available,
      };
      if (menuForm.id) {
        await api.updateMenu(menuForm.id, payload, staffPin);
        onNotify('Menu berhasil diperbarui!');
      } else {
        await api.createMenu(payload, staffPin);
        onNotify('Menu baru berhasil ditambahkan!');
      }
      setMenuForm(null);
      await loadAll();
      onMenusUpdated();
    } catch (err) {
      onNotify(err.message);
    } finally {
      setSavingMenu(false);
    }
  }

  async function toggleAvailability(menu) {
    try {
      await api.updateMenu(menu.id, { is_available: !menu.is_available }, staffPin);
      await loadAll();
      onMenusUpdated();
    } catch (err) {
      onNotify(err.message);
    }
  }

  async function handleDeleteMenu(menu) {
    if (!window.confirm(`Hapus menu "${menu.name}"?`)) return;
    try {
      await api.deleteMenu(menu.id, staffPin);
      onNotify('Menu dihapus');
      await loadAll();
      onMenusUpdated();
    } catch (err) {
      onNotify(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.saveSettings(settingsForm, staffPin);
      setSettingsForm(res.settings);
      if (res.settings.staff_pin && res.settings.staff_pin !== staffPin) {
        onPinChanged(res.settings.staff_pin);
      }
      onSettingsUpdated();
      onNotify('Pengaturan toko disimpan!');
    } catch (err) {
      onNotify(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  function copyLink(url) {
    navigator.clipboard?.writeText(url);
    onNotify('Link disalin ke clipboard!');
  }

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', color: 'var(--maroon)' }}>Kelola Menu & Toko</h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            Ubah harga, modal/HPP, stok menu, PIN kasir, serta akses link HP & bio Instagram.
          </div>
        </div>
      </div>

      <div className="chip-wrap">
        <button
          type="button"
          className={`chip ${subTab === 'menus' ? 'active' : ''}`}
          onClick={() => setSubTab('menus')}
        >
          Daftar Menu & Harga
        </button>
        <button
          type="button"
          className={`chip ${subTab === 'store' ? 'active' : ''}`}
          onClick={() => setSubTab('store')}
        >
          Buka di HP (QR) & Pengaturan
        </button>
      </div>

      {subTab === 'menus' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setMenuForm({ ...EMPTY_MENU })}
            >
              <Plus size={16} /> Tambah Menu Baru
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {menus.map((m) => (
              <div
                key={m.id}
                className="card"
                style={{
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 220, flex: '1 1 220px' }}>
                  <img
                    src={m.image_url || '/images/logo.jpg'}
                    alt={m.name}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 12,
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{m.name}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--maroon)', fontWeight: 800 }}>
                      Jual: {formatRp(m.price)}{' '}
                      <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
                        • Modal/HPP: {formatRp(m.cost_price)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                      {m.category} •{' '}
                      {m.stock === null ? 'Stok: Tanpa Batas' : `Stok: ${m.stock}`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${m.is_available ? 'btn-green' : 'btn-danger'}`}
                    onClick={() => toggleAvailability(m)}
                  >
                    {m.is_available ? 'Tersedia' : 'Habis'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openEditMenu(m)}
                  >
                    <Edit3 size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteMenu(m)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'store' && (
        <div className="pos-layout">
          {/* QR & Mobile Access */}
          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={18} color="var(--maroon)" />
              <h3 style={{ fontSize: '1.08rem' }}>Buka Aplikasi di HP (PWA)</h3>
            </div>

            {shareInfo?.qr_data_url && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <img
                  src={shareInfo.qr_data_url}
                  alt="QR Code dapyur.salma"
                  style={{
                    width: 210,
                    height: 210,
                    borderRadius: 16,
                    border: '1px solid var(--border)',
                  }}
                />
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div>
                    <span className="label">Link Order Customer (Bio Instagram)</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input className="input" readOnly value={shareInfo.public_url || ''} />
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => copyLink(shareInfo.public_url)}
                      >
                        <Copy size={15} /> Salin
                      </button>
                    </div>
                  </div>
                  {shareInfo.admin_url && (
                    <div>
                      <span className="label">Link Portal Admin & Kasir (Khusus Owner)</span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input className="input" readOnly value={shareInfo.admin_url} />
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => copyLink(shareInfo.admin_url)}
                        >
                          <Copy size={15} /> Salin
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'var(--cream)',
                border: '1px solid var(--border)',
                fontSize: '0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Smartphone size={15} color="var(--maroon)" /> Status Database & Cara Pakai di HP:
              </div>
              <div>
                Database aktif:{' '}
                <strong>
                  {dbDriver === 'supabase' ? 'Supabase Cloud (PostgreSQL)' : 'SQLite Lokal'}
                </strong>
              </div>
              <div>1. Di komputer + HP satu Wi-Fi, scan QR di atas lalu pilih <strong>Tambahkan ke Layar Utama / Install App</strong> di browser HP.</div>
              <div>2. Untuk link bio IG <strong>@dapyursalma</strong> aktif 24 jam tanpa laptop nyala, deploy folder ini ke <strong>Vercel</strong> (isi env <code>SUPABASE_URL</code> &amp; <code>SUPABASE_SECRET_KEY</code>).</div>
            </div>
          </div>

          {/* Store Settings Form */}
          {settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="card"
              style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <h3 style={{ fontSize: '1.08rem' }}>Pengaturan Toko & Otomasi Keuangan</h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="label" htmlFor="set-name">
                    Nama Toko
                  </label>
                  <input
                    id="set-name"
                    className="input"
                    value={settingsForm.store_name || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, store_name: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="label" htmlFor="set-wa">
                    WhatsApp Toko
                  </label>
                  <input
                    id="set-wa"
                    className="input"
                    value={settingsForm.whatsapp || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, whatsapp: e.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="label" htmlFor="set-tag">
                  Tagline
                </label>
                <input
                  id="set-tag"
                  className="input"
                  value={settingsForm.tagline || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, tagline: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="label" htmlFor="set-bank">
                  Info Rekening / E-Wallet (muncul saat checkout QRIS/Transfer)
                </label>
                <input
                  id="set-bank"
                  className="input"
                  value={settingsForm.bank_info || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bank_info: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="label" htmlFor="set-qris-note">
                  Catatan Pembayaran QRIS Customer
                </label>
                <textarea
                  id="set-qris-note"
                  className="textarea"
                  rows={2}
                  value={settingsForm.qris_note || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, qris_note: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="label" htmlFor="set-qris-img">
                  URL Gambar QRIS
                </label>
                <input
                  id="set-qris-img"
                  className="input"
                  value={settingsForm.qris_image_url || '/images/qris-dapyursalma.jpg'}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, qris_image_url: e.target.value })
                  }
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="label" htmlFor="set-open">
                    Status Order Customer
                  </label>
                  <select
                    id="set-open"
                    className="select"
                    value={settingsForm.is_open || '1'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, is_open: e.target.value })
                    }
                  >
                    <option value="1">Buka (Terima Order)</option>
                    <option value="0">Tutup Sementara</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="set-pin">
                    PIN Kasir (4-8 digit)
                  </label>
                  <input
                    id="set-pin"
                    className="input"
                    value={settingsForm.staff_pin || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, staff_pin: e.target.value })
                    }
                  />
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: '8px 10px',
                  background: 'var(--amber-soft)',
                  borderRadius: 10,
                }}
              >
                <input
                  type="checkbox"
                  checked={settingsForm.auto_record_hpp === '1'}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      auto_record_hpp: e.target.checked ? '1' : '0',
                    })
                  }
                />
                Catat Modal/HPP menu otomatis ke daftar Pengeluaran tiap penjualan lunas
              </label>

              <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                <Save size={16} />
                {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Add / Edit Menu Modal */}
      {menuForm && (
        <div className="modal-backdrop" onClick={() => setMenuForm(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.12rem' }}>
                {menuForm.id ? 'Edit Menu' : 'Tambah Menu Baru'}
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setMenuForm(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSaveMenu}
              style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 14 }}
            >
              <div>
                <label className="label">Nama Menu *</label>
                <input
                  className="input"
                  required
                  value={menuForm.name}
                  onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="label">Kategori</label>
                  <input
                    className="input"
                    value={menuForm.category}
                    onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Stok (kosongkan = tanpa batas)</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    placeholder="Tak terbatas"
                    value={menuForm.stock}
                    onChange={(e) => setMenuForm({ ...menuForm, stock: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="label">Harga Jual (Rp) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    className="input"
                    value={menuForm.price}
                    onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Modal / HPP per porsi (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={menuForm.cost_price}
                    onChange={(e) => setMenuForm({ ...menuForm, cost_price: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="label">Varian (pisahkan dengan koma)</label>
                <input
                  className="input"
                  placeholder="Contoh: Coklat, Matcha, Tiramisu"
                  value={menuForm.variantsText}
                  onChange={(e) => setMenuForm({ ...menuForm, variantsText: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Catatan Harga / Label Kecil</label>
                <input
                  className="input"
                  placeholder="Contoh: Isi 9 pcs/box atau Rp 1.000/pc"
                  value={menuForm.price_note}
                  onChange={(e) => setMenuForm({ ...menuForm, price_note: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Deskripsi Singkat</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={menuForm.description}
                  onChange={(e) => setMenuForm({ ...menuForm, description: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Foto Menu (pilih atau tempel URL)</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  {PRESET_IMAGES.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      className={`chip ${menuForm.image_url === img.url ? 'active' : ''}`}
                      onClick={() => setMenuForm({ ...menuForm, image_url: img.url })}
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
                <input
                  className="input"
                  value={menuForm.image_url}
                  onChange={(e) => setMenuForm({ ...menuForm, image_url: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={menuForm.is_best_seller}
                    onChange={(e) =>
                      setMenuForm({ ...menuForm, is_best_seller: e.target.checked })
                    }
                  />
                  Tandai Best Seller
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={menuForm.is_available}
                    onChange={(e) =>
                      setMenuForm({ ...menuForm, is_available: e.target.checked })
                    }
                  />
                  Tersedia untuk dipesan
                </label>
              </div>

              <button type="submit" className="btn btn-primary" disabled={savingMenu}>
                {savingMenu ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
