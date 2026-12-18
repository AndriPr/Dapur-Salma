import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Calculator,
  ClipboardList,
  Copy,
  Database,
  ExternalLink,
  LogOut,
  RefreshCw,
  Settings,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import AdminMenuSettings from './components/AdminMenuSettings.jsx';
import CustomerStore from './components/CustomerStore.jsx';
import FinancePanel from './components/FinancePanel.jsx';
import KasirPos from './components/KasirPos.jsx';
import OrderQueue from './components/OrderQueue.jsx';
import PinGateModal from './components/PinGateModal.jsx';
import { api } from './utils/api.js';

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.08, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.24);
    });
  } catch {
    // ignore audio block
  }
}

function isAdminPath() {
  return window.location.pathname.startsWith('/admin');
}

export default function App() {
  const [adminMode, setAdminMode] = useState(() => isAdminPath());
  const [activeTab, setActiveTab] = useState('kasir');
  const [menus, setMenus] = useState([]);
  const [settings, setSettings] = useState({});
  const [dbDriver, setDbDriver] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [schemaSetup, setSchemaSetup] = useState(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const seenOrderIds = useRef(new Set());

  const [staffPin, setStaffPin] = useState(() => sessionStorage.getItem('dapyur_staff_pin') || '');
  const [financeRefresh, setFinanceRefresh] = useState(0);
  const [installPrompt, setInstallPrompt] = useState(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3400);
  }, []);

  useEffect(() => {
    function handlePopState() {
      setAdminMode(isAdminPath());
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setMenus(data.menus || []);
      setSettings(data.settings || {});
      setDbDriver(data.driver || '');
      setSchemaSetup(null);
    } catch (err) {
      if (err.code === 'SCHEMA_NOT_READY') {
        try {
          const setup = await api.setupSql();
          setSchemaSetup(setup);
        } catch {
          setSchemaSetup({ sql: '', sql_editor_url: 'https://supabase.com/dashboard' });
        }
      } else {
        notify(err.message || 'Gagal memuat data toko');
      }
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadOrders = useCallback(
    async ({ notifyNew = false } = {}) => {
      if (!staffPin || !adminMode) return;
      try {
        const data = await api.getOrders({ limit: 150 }, staffPin);
        const list = data.orders || [];
        if (notifyNew && seenOrderIds.current.size > 0) {
          const newCustomerOrders = list.filter(
            (o) => !seenOrderIds.current.has(o.id) && o.source === 'customer'
          );
          if (newCustomerOrders.length > 0) {
            playOrderChime();
            const latest = newCustomerOrders[0];
            notify(`Order baru masuk dari ${latest.customer_name} (#${latest.order_code})`);
            setFinanceRefresh((n) => n + 1);
          }
        }
        seenOrderIds.current = new Set(list.map((o) => o.id));
        setOrders(list);
      } catch (err) {
        if (err.status === 401) {
          sessionStorage.removeItem('dapyur_staff_pin');
          setStaffPin('');
        }
      }
    },
    [staffPin, adminMode, notify]
  );

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (adminMode && staffPin) {
      loadOrders({ notifyNew: false });
    }
  }, [adminMode, staffPin, loadOrders]);

  useEffect(() => {
    function handleBeforeInstall(e) {
      e.preventDefault();
      setInstallPrompt(e);
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  // Staff real-time sync only when inside unlocked /admin portal
  useEffect(() => {
    if (!adminMode || !staffPin) return;

    const es = new EventSource(`/api/events?pin=${encodeURIComponent(staffPin)}`);
    es.addEventListener('order_created', () => {
      loadOrders({ notifyNew: true });
      setFinanceRefresh((n) => n + 1);
    });
    es.addEventListener('order_updated', () => {
      loadOrders({ notifyNew: false });
      setFinanceRefresh((n) => n + 1);
    });
    es.addEventListener('finance_updated', () => {
      setFinanceRefresh((n) => n + 1);
    });
    es.addEventListener('menu_updated', () => {
      loadBootstrap();
    });
    es.addEventListener('settings_updated', () => {
      loadBootstrap();
    });

    const pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOrders({ notifyNew: true });
      }
    }, 12000);

    return () => {
      es.close();
      clearInterval(pollTimer);
    };
  }, [adminMode, staffPin, loadOrders, loadBootstrap]);

  const activeQueueCount = useMemo(
    () => orders.filter((o) => ['baru', 'diproses', 'siap'].includes(o.order_status)).length,
    [orders]
  );

  async function triggerInstallPwa() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      notify('Aplikasi dapyur.salma terpasang di HP!');
      setInstallPrompt(null);
    }
  }

  function handleUnlocked(pin) {
    sessionStorage.setItem('dapyur_staff_pin', pin);
    setStaffPin(pin);
    setActiveTab('kasir');
    notify('Selamat datang di Kasir & Admin dapyur.salma');
  }

  function handleLockStaff() {
    sessionStorage.removeItem('dapyur_staff_pin');
    setStaffPin('');
    setOrders([]);
    seenOrderIds.current = new Set();
    notify('Sesi admin dikunci');
  }

  function navigateToCustomerStore() {
    window.history.pushState({}, '', '/');
    setAdminMode(false);
    document.title = 'dapyur.salma — Order Camilan & Sistem Kasir';
  }

  const staffTabs = [
    { id: 'kasir', label: 'Kasir', icon: Calculator },
    { id: 'antrean', label: 'Antrean', icon: ClipboardList, badge: activeQueueCount },
    { id: 'keuangan', label: 'Keuangan', icon: Wallet },
    { id: 'kelola', label: 'Kelola', icon: Settings },
    { id: 'order', label: 'Toko', icon: Store },
  ];

  const isUnlockedAdmin = adminMode && Boolean(staffPin);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div
            className="brand-lockup"
            style={{ cursor: isUnlockedAdmin ? 'pointer' : 'default' }}
            onClick={() => isUnlockedAdmin && setActiveTab('kasir')}
          >
            <img src="/images/logo.jpg" alt="dapyur.salma" className="brand-avatar" />
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">{settings.store_name || 'dapyur.salma'}</div>
              <div className="brand-sub">
                {settings.tagline || 'Pasangan Sempurna untuk Camilan Anda'}
              </div>
            </div>
          </div>

          {!schemaSetup && isUnlockedAdmin && (
            <>
              <nav className="desktop-nav" aria-label="Navigasi Admin & Kasir">
                {staffTabs.map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`nav-pill ${activeTab === t.id ? 'active' : ''}`}
                      onClick={() => setActiveTab(t.id)}
                    >
                      <Icon size={16} />
                      <span>{t.label}</span>
                      {t.badge > 0 && <span className="nav-badge">{t.badge}</span>}
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleLockStaff}
                title="Kunci Portal Admin"
              >
                <LogOut size={15} /> Kunci
              </button>
            </>
          )}
        </div>
      </header>

      <main style={{ flex: 1 }}>
        {loading ? (
          <div className="container" style={{ textAlign: 'center', padding: 48, color: 'var(--muted)' }}>
            Memuat aplikasi dapyur.salma...
          </div>
        ) : schemaSetup ? (
          <div className="container" style={{ maxWidth: 680 }}>
            <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'var(--maroon-soft)',
                    color: 'var(--maroon)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Database size={22} />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.2rem', color: 'var(--maroon)' }}>
                    Database Supabase Siap Diinisialisasi
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    Koneksi ke Supabase berhasil, tinggal buat tabelnya sekali klik di SQL Editor.
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--cream)',
                  border: '1px solid var(--border)',
                  fontSize: '0.84rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div>1. Klik tombol <strong>Salin SQL Setup</strong> di bawah ini.</div>
                <div>2. Buka <strong>SQL Editor Supabase</strong>, tempel (Ctrl+V), lalu klik <strong>Run</strong>.</div>
                <div>3. Kembali ke halaman ini dan klik <strong>Muat Ulang Aplikasi</strong>.</div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    navigator.clipboard?.writeText(schemaSetup.sql || '');
                    notify('SQL Setup disalin! Silakan paste & Run di Supabase SQL Editor.');
                  }}
                >
                  <Copy size={16} /> Salin SQL Setup
                </button>
                <a
                  href={schemaSetup.sql_editor_url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-amber"
                  style={{ textDecoration: 'none' }}
                >
                  Buka SQL Editor Supabase <ExternalLink size={15} />
                </a>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setLoading(true);
                    loadBootstrap();
                  }}
                >
                  <RefreshCw size={15} /> Muat Ulang Aplikasi
                </button>
              </div>
            </div>
          </div>
        ) : !adminMode ? (
          <CustomerStore
            menus={menus}
            settings={settings}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={triggerInstallPwa}
            onNotify={notify}
          />
        ) : !staffPin ? (
          <PinGateModal
            onUnlocked={handleUnlocked}
            onBackToStore={navigateToCustomerStore}
          />
        ) : (
          <>
            {activeTab === 'kasir' && (
              <KasirPos
                menus={menus}
                settings={settings}
                staffPin={staffPin}
                onOrderCreated={() => {
                  loadOrders();
                  loadBootstrap();
                  setFinanceRefresh((n) => n + 1);
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'antrean' && (
              <OrderQueue
                orders={orders}
                settings={settings}
                staffPin={staffPin}
                onReloadOrders={() => {
                  loadOrders();
                  loadBootstrap();
                  setFinanceRefresh((n) => n + 1);
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'keuangan' && (
              <FinancePanel
                staffPin={staffPin}
                refreshSignal={financeRefresh}
                onNotify={notify}
              />
            )}

            {activeTab === 'kelola' && (
              <AdminMenuSettings
                staffPin={staffPin}
                dbDriver={dbDriver}
                onMenusUpdated={loadBootstrap}
                onSettingsUpdated={loadBootstrap}
                onPinChanged={(nextPin) => {
                  sessionStorage.setItem('dapyur_staff_pin', nextPin);
                  setStaffPin(nextPin);
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'order' && (
              <CustomerStore
                menus={menus}
                settings={settings}
                canInstallPwa={Boolean(installPrompt)}
                onInstallPwa={triggerInstallPwa}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {isUnlockedAdmin && !schemaSetup && (
        <nav className="bottom-nav" aria-label="Navigasi HP Admin">
          {staffTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={`bottom-nav-btn ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => setActiveTab(t.id)}
              >
                <Icon size={20} />
                <span>{t.label}</span>
                {t.badge > 0 && <span className="bottom-nav-badge">{t.badge}</span>}
              </button>
            );
          })}
        </nav>
      )}

      {toast && (
        <div className="toast" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BellRing size={16} color="var(--amber)" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            style={{ background: 'transparent', border: 'none', color: '#fff', padding: 2 }}
            onClick={() => setToast('')}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
