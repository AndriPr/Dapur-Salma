import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api } from '../utils/api.js';
import {
  daysAgoISO,
  formatRp,
  formatShortDate,
  monthStartISO,
  todayISO,
} from '../utils/format.js';

const EXPENSE_CATEGORIES = [
  'Belanja Bahan',
  'Kemasan & Mika',
  'Gas & Listrik',
  'Ongkir / Transport',
  'Gaji / Upah',
  'Operasional Lain',
];

const INCOME_CATEGORIES = ['Pemasukan Lain', 'Modal Tambahan'];

export default function FinancePanel({ staffPin, refreshSignal, onNotify }) {
  const [preset, setPreset] = useState('bulan');
  const [fromDate, setFromDate] = useState(monthStartISO());
  const [toDate, setToDate] = useState(todayISO());
  const [typeFilter, setTypeFilter] = useState('semua');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  // Add entry form
  const [entryType, setEntryType] = useState('pengeluaran');
  const [category, setCategory] = useState('Belanja Bahan');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [entryDate, setEntryDate] = useState(todayISO());
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getFinance(
        {
          from: fromDate || '',
          to: toDate || '',
          type: typeFilter === 'semua' ? '' : typeFilter,
        },
        staffPin
      );
      setReport(data);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, typeFilter, staffPin, onNotify]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance, refreshSignal]);

  function applyPreset(nextPreset) {
    setPreset(nextPreset);
    const today = todayISO();
    if (nextPreset === 'hari') {
      setFromDate(today);
      setToDate(today);
    } else if (nextPreset === '7hari') {
      setFromDate(daysAgoISO(6));
      setToDate(today);
    } else if (nextPreset === 'bulan') {
      setFromDate(monthStartISO());
      setToDate(today);
    } else {
      setFromDate('');
      setToDate('');
    }
  }

  function switchEntryType(nextType) {
    setEntryType(nextType);
    setCategory(nextType === 'pengeluaran' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
  }

  async function handleAddEntry(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.addFinanceEntry(
        {
          type: entryType,
          category,
          amount: Number(amount),
          payment_method: paymentMethod,
          entry_date: entryDate,
          description,
        },
        staffPin
      );
      setAmount('');
      setDescription('');
      onNotify(
        entryType === 'pengeluaran'
          ? 'Pengeluaran berhasil dicatat!'
          : 'Pemasukan tambahan berhasil dicatat!'
      );
      loadFinance();
    } catch (err) {
      onNotify(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Hapus catatan keuangan ini?')) return;
    try {
      await api.deleteFinanceEntry(id, staffPin);
      onNotify('Catatan dihapus');
      loadFinance();
    } catch (err) {
      onNotify(err.message);
    }
  }

  const summary = report?.summary || {
    total_pemasukan: 0,
    total_pengeluaran: 0,
    total_pengeluaran_operasional: 0,
    total_hpp_tercatat: 0,
    estimasi_hpp_penjualan: 0,
    laba_bersih: 0,
    orders_count: 0,
    paid_orders_count: 0,
    pending_orders_count: 0,
  };

  const dailySeries = report?.daily_series || [];
  const maxBar = Math.max(
    1,
    ...dailySeries.map((d) => Math.max(d.pemasukan, d.pengeluaran))
  );

  const exportUrl = `/api/finance/export.csv?${new URLSearchParams({
    from: fromDate || '',
    to: toDate || '',
    type: typeFilter === 'semua' ? '' : typeFilter,
    pin: staffPin,
  }).toString()}`;

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header & Export */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', color: 'var(--maroon)' }}>
            Keuangan: Pemasukan & Pengeluaran
          </h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            Semua penjualan lunas otomatis masuk sini beserta estimasi modal (HPP) & catatan belanja.
          </div>
        </div>
        <a
          href={exportUrl}
          className="btn btn-outline btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <Download size={15} /> Export CSV / Excel
        </a>
      </div>

      {/* Period Filters */}
      <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="chip-row">
          {[
            { id: 'hari', label: 'Hari Ini' },
            { id: '7hari', label: '7 Hari' },
            { id: 'bulan', label: 'Bulan Ini' },
            { id: 'semua', label: 'Semua Waktu' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip ${preset === p.id ? 'active' : ''}`}
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label className="label" htmlFor="fin-from">
              Dari Tanggal
            </label>
            <input
              id="fin-from"
              type="date"
              className="input"
              value={fromDate}
              onChange={(e) => {
                setPreset('custom');
                setFromDate(e.target.value);
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="fin-to">
              Sampai Tanggal
            </label>
            <input
              id="fin-to"
              type="date"
              className="input"
              value={toDate}
              onChange={(e) => {
                setPreset('custom');
                setToDate(e.target.value);
              }}
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <ArrowUpCircle size={14} color="var(--green)" /> Total Pemasukan
          </div>
          <div className="kpi-val" style={{ color: 'var(--green)' }}>
            {formatRp(summary.total_pemasukan)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 3 }}>
            {summary.paid_orders_count} order lunas
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <ArrowDownCircle size={14} color="var(--red)" /> Total Pengeluaran
          </div>
          <div className="kpi-val" style={{ color: 'var(--red)' }}>
            {formatRp(summary.total_pengeluaran)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 3 }}>
            Belanja: {formatRp(summary.total_pengeluaran_operasional)} • HPP: {formatRp(summary.total_hpp_tercatat)}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Wallet size={14} color="var(--maroon)" /> Laba / Saldo Bersih
          </div>
          <div
            className="kpi-val"
            style={{ color: summary.laba_bersih >= 0 ? 'var(--maroon)' : 'var(--red)' }}
          >
            {formatRp(summary.laba_bersih)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 3 }}>
            Pemasukan − Pengeluaran
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label">Est. Modal HPP Produk</div>
          <div className="kpi-val" style={{ color: 'var(--amber)' }}>
            {formatRp(summary.estimasi_hpp_penjualan)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 3 }}>
            {summary.pending_orders_count} order belum bayar
          </div>
        </div>
      </div>

      {/* Add Manual Expense / Income + Daily Chart */}
      <div className="pos-layout">
        <form
          onSubmit={handleAddEntry}
          className="card"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h3 style={{ fontSize: '1.08rem' }}>Catat Pengeluaran / Pemasukan Manual</h3>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`chip ${entryType === 'pengeluaran' ? 'active' : ''}`}
              onClick={() => switchEntryType('pengeluaran')}
            >
              Pengeluaran (Belanja/Biaya)
            </button>
            <button
              type="button"
              className={`chip ${entryType === 'pemasukan' ? 'active' : ''}`}
              onClick={() => switchEntryType('pemasukan')}
            >
              Pemasukan Lain
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="label" htmlFor="fin-cat">
                Kategori
              </label>
              <select
                id="fin-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {(entryType === 'pengeluaran' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="fin-amt">
                Nominal (Rp) *
              </label>
              <input
                id="fin-amt"
                type="number"
                min="1"
                required
                className="input"
                placeholder="Contoh: 50000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="label" htmlFor="fin-method">
                Metode
              </label>
              <select
                id="fin-method"
                className="select"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="Tunai">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="Transfer">Transfer</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="fin-date">
                Tanggal
              </label>
              <input
                id="fin-date"
                type="date"
                className="input"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="fin-desc">
              Keterangan *
            </label>
            <input
              id="fin-desc"
              className="input"
              required
              placeholder={
                entryType === 'pengeluaran'
                  ? 'Contoh: Beli tepung tapioka, ayam suwir & kemangi'
                  : 'Contoh: Saldo awal laci kasir'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Plus size={16} />
            {submitting
              ? 'Menyimpan...'
              : entryType === 'pengeluaran'
                ? 'Simpan Pengeluaran'
                : 'Simpan Pemasukan'}
          </button>
        </form>

        {/* Chart & Analytics */}
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ fontSize: '1.08rem' }}>Grafik Harian & Menu Terlaris</h3>

          {dailySeries.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
              Belum ada data grafik untuk rentang tanggal ini.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 12, fontSize: '0.74rem', fontWeight: 700 }}>
                <span style={{ color: 'var(--green)' }}>■ Pemasukan</span>
                <span style={{ color: 'var(--red)' }}>■ Pengeluaran</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120, overflowX: 'auto', paddingBottom: 4 }}>
                {dailySeries.map((d) => {
                  const inH = Math.round((d.pemasukan / maxBar) * 90);
                  const outH = Math.round((d.pengeluaran / maxBar) * 90);
                  return (
                    <div
                      key={d.date}
                      title={`${d.date}\nPemasukan: ${formatRp(d.pemasukan)}\nPengeluaran: ${formatRp(d.pengeluaran)}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        minWidth: 34,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 94 }}>
                        <div
                          style={{
                            width: 11,
                            height: Math.max(3, inH),
                            background: 'var(--green)',
                            borderRadius: '4px 4px 0 0',
                          }}
                        />
                        <div
                          style={{
                            width: 11,
                            height: Math.max(3, outH),
                            background: 'var(--red)',
                            borderRadius: '4px 4px 0 0',
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--muted)' }}>
                        {formatShortDate(d.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {report?.top_menus?.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
                Menu Terlaris (Lunas)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {report.top_menus.slice(0, 5).map((m) => (
                  <div
                    key={m.menu_name}
                    style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}
                  >
                    <span>
                      {m.menu_name} <strong>({m.total_qty}x)</strong>
                    </span>
                    <strong style={{ color: 'var(--maroon)' }}>{formatRp(m.total_omzet)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report?.expense_by_category?.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
                Rincian Pengeluaran per Kategori
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {report.expense_by_category.map((c) => (
                  <div
                    key={c.category}
                    style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}
                  >
                    <span>{c.category}</span>
                    <strong style={{ color: 'var(--red)' }}>{formatRp(c.total)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ledger Entries */}
      <div className="card" style={{ padding: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 12,
          }}
        >
          <h3 style={{ fontSize: '1.08rem' }}>Buku Kas & Riwayat Transaksi</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { id: 'semua', label: 'Semua' },
              { id: 'pemasukan', label: 'Pemasukan' },
              { id: 'pengeluaran', label: 'Pengeluaran' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`chip ${typeFilter === t.id ? 'active' : ''}`}
                onClick={() => setTypeFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !report ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>Memuat catatan keuangan...</div>
        ) : !report?.entries?.length ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>
            Belum ada transaksi tercatat pada filter ini.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {report.entries.map((entry) => (
              <div
                key={entry.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--cream)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      className={`badge ${
                        entry.type === 'pemasukan' ? 'badge-green' : 'badge-red'
                      }`}
                    >
                      {entry.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'}
                    </span>
                    <span className="badge badge-amber">{entry.category}</span>
                    {entry.is_auto && (
                      <span className="badge badge-blue">Otomatis</span>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: 4 }}>
                    {entry.description}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                    {entry.entry_date} • {entry.payment_method}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong
                    style={{
                      fontSize: '0.95rem',
                      color: entry.type === 'pemasukan' ? 'var(--green)' : 'var(--red)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {entry.type === 'pemasukan' ? '+' : '-'}
                    {formatRp(entry.amount)}
                  </strong>
                  {!entry.is_auto && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ padding: '6px 8px' }}
                      title="Hapus catatan"
                      onClick={() => handleDelete(entry.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
