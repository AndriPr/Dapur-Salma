import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import {
  broadcastOrderTrack,
  broadcastStaff,
  registerStaffClient,
  registerTrackClient,
} from './events.js';
import {
  checkSchemaReady,
  createFinanceEntry,
  createMenu,
  createOrder,
  deleteFinanceEntry,
  deleteMenu,
  getAllSettings,
  getDriverName,
  getFinanceReport,
  getOrderByCode,
  getPublicSettings,
  listMenus,
  listOrders,
  localDateString,
  updateMenu,
  updateOrder,
  updateSettings,
} from './services.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SCHEMA_SQL_PATH = path.join(ROOT_DIR, 'supabase', 'schema.sql');

const app = express();
app.use(express.json({ limit: '2mb' }));

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

async function getStaffPin() {
  const settings = await getAllSettings();
  return settings.staff_pin || '9568';
}

async function isValidPin(req) {
  const pin = req.headers['x-staff-pin'] || req.query.pin || '';
  if (!pin) return false;
  const current = await getStaffPin();
  return String(pin) === String(current);
}

const requireStaff = asyncHandler(async (req, res, next) => {
  if (!(await isValidPin(req))) {
    return res.status(401).json({ error: 'PIN Kasir diperlukan atau salah.' });
  }
  next();
});

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function getSupabaseProjectRef() {
  const raw = process.env.SUPABASE_URL || '';
  const match = raw.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : '';
}

// Health check
app.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    const schema = await checkSchemaReady();
    res.json({
      ok: schema.ok,
      driver: getDriverName(),
      schema_ready: schema.schema_ready,
      project_ref: getSupabaseProjectRef(),
      today: localDateString(),
      message: schema.message || '',
    });
  })
);

// Public SQL migration helper (only exposes non-secret schema.sql when schema isn't ready)
app.get(
  '/api/setup-sql',
  asyncHandler(async (req, res) => {
    const sql = fs.existsSync(SCHEMA_SQL_PATH)
      ? fs.readFileSync(SCHEMA_SQL_PATH, 'utf8')
      : '';
    res.json({
      project_ref: getSupabaseProjectRef(),
      sql_editor_url: getSupabaseProjectRef()
        ? `https://supabase.com/dashboard/project/${getSupabaseProjectRef()}/sql/new`
        : 'https://supabase.com/dashboard',
      sql,
    });
  })
);

// Public bootstrap for customer storefront
app.get(
  '/api/bootstrap',
  asyncHandler(async (req, res) => {
    const [settings, menus] = await Promise.all([
      getPublicSettings(),
      listMenus({ includeUnavailable: false }),
    ]);
    res.json({
      driver: getDriverName(),
      settings,
      menus,
      today: localDateString(),
    });
  })
);

// Staff authentication verification
app.post(
  '/api/auth/verify',
  asyncHandler(async (req, res) => {
    const pin = String(req.body?.pin || '');
    const expected = await getStaffPin();
    if (pin !== expected) {
      return res.status(401).json({ ok: false, error: 'PIN Kasir salah.' });
    }
    res.json({ ok: true });
  })
);

// Real-time Server-Sent Events (active on persistent Node servers)
app.get(
  '/api/events',
  asyncHandler(async (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');

    const trackCode = String(req.query.track || '').trim();
    if (trackCode) {
      registerTrackClient(trackCode, res);
    } else if (await isValidPin(req)) {
      registerStaffClient(res);
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    res.on('close', () => clearInterval(heartbeat));
  })
);

// Menus
app.get(
  '/api/menus',
  asyncHandler(async (req, res) => {
    const includeAll = req.query.all === '1' && (await isValidPin(req));
    const menus = await listMenus({ includeUnavailable: includeAll });
    res.json({ menus });
  })
);

app.post(
  '/api/menus',
  requireStaff,
  asyncHandler(async (req, res) => {
    const menu = await createMenu(req.body);
    broadcastStaff('menu_updated', { action: 'create', menu });
    res.status(201).json({ menu });
  })
);

app.put(
  '/api/menus/:id',
  requireStaff,
  asyncHandler(async (req, res) => {
    const menu = await updateMenu(Number(req.params.id), req.body);
    broadcastStaff('menu_updated', { action: 'update', menu });
    res.json({ menu });
  })
);

app.delete(
  '/api/menus/:id',
  requireStaff,
  asyncHandler(async (req, res) => {
    await deleteMenu(Number(req.params.id));
    broadcastStaff('menu_updated', { action: 'delete', id: Number(req.params.id) });
    res.json({ ok: true });
  })
);

// Orders
app.post(
  '/api/orders',
  asyncHandler(async (req, res) => {
    const payload = req.body || {};
    if (payload.source === 'kasir' && !(await isValidPin(req))) {
      return res.status(401).json({ error: 'PIN Kasir diperlukan untuk order POS.' });
    }
    const order = await createOrder(payload);
    broadcastStaff('order_created', order);
    broadcastStaff('finance_updated', { order_id: order.id });
    if (order.items.length > 0) {
      broadcastStaff('menu_updated', { action: 'stock_sync' });
    }
    res.status(201).json({ order });
  })
);

app.get(
  '/api/orders/track/:code',
  asyncHandler(async (req, res) => {
    const order = await getOrderByCode(String(req.params.code || '').trim());
    if (!order) {
      return res.status(404).json({ error: 'Kode pesanan tidak ditemukan.' });
    }
    res.json({
      order: {
        order_code: order.order_code,
        customer_name: order.customer_name,
        fulfillment_type: order.fulfillment_type,
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        order_status: order.order_status,
        subtotal: order.subtotal,
        discount: order.discount,
        delivery_fee: order.delivery_fee,
        total: order.total,
        created_at: order.created_at,
        updated_at: order.updated_at,
        items: order.items.map((it) => ({
          menu_name: it.menu_name,
          variant: it.variant,
          qty: it.qty,
          unit_price: it.unit_price,
          line_total: it.line_total,
          item_note: it.item_note,
        })),
      },
    });
  })
);

app.get(
  '/api/orders',
  requireStaff,
  asyncHandler(async (req, res) => {
    const orders = await listOrders({
      status: req.query.status,
      source: req.query.source,
      date: req.query.date,
      limit: req.query.limit,
    });
    res.json({ orders });
  })
);

app.patch(
  '/api/orders/:id',
  requireStaff,
  asyncHandler(async (req, res) => {
    const order = await updateOrder(Number(req.params.id), req.body || {});
    broadcastStaff('order_updated', order);
    broadcastStaff('finance_updated', { order_id: order.id });
    broadcastOrderTrack(order);
    res.json({ order });
  })
);

// Finance & Expenses
app.get(
  '/api/finance',
  requireStaff,
  asyncHandler(async (req, res) => {
    const report = await getFinanceReport({
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
    });
    res.json(report);
  })
);

app.post(
  '/api/finance',
  requireStaff,
  asyncHandler(async (req, res) => {
    const entry = await createFinanceEntry(req.body || {});
    broadcastStaff('finance_updated', { entry });
    res.status(201).json({ entry });
  })
);

app.delete(
  '/api/finance/:id',
  requireStaff,
  asyncHandler(async (req, res) => {
    await deleteFinanceEntry(Number(req.params.id));
    broadcastStaff('finance_updated', { deleted_id: Number(req.params.id) });
    res.json({ ok: true });
  })
);

app.get(
  '/api/finance/export.csv',
  requireStaff,
  asyncHandler(async (req, res) => {
    const report = await getFinanceReport({
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
    });
    const header = ['Tanggal', 'Tipe', 'Kategori', 'Keterangan', 'Metode', 'Nominal', 'Otomatis'];
    const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    for (const e of report.entries) {
      lines.push(
        [
          e.entry_date,
          e.type,
          e.category,
          e.description,
          e.payment_method,
          e.amount,
          e.is_auto ? 'Ya' : 'Manual',
        ]
          .map(csvEscape)
          .join(',')
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="keuangan-dapyur-salma-${localDateString()}.csv"`
    );
    res.send('\uFEFF' + lines.join('\r\n'));
  })
);

// Settings & Mobile Share QR
app.get(
  '/api/settings',
  requireStaff,
  asyncHandler(async (req, res) => {
    const settings = await getAllSettings();
    res.json({ settings });
  })
);

app.put(
  '/api/settings',
  requireStaff,
  asyncHandler(async (req, res) => {
    const settings = await updateSettings(req.body || {});
    broadcastStaff('settings_updated', settings);
    res.json({ settings });
  })
);

app.get(
  '/api/share-info',
  requireStaff,
  asyncHandler(async (req, res) => {
    const port = Number(process.env.PORT || 3000);
    const ips = getLanAddresses();
    const hostHeader = req.headers.host || `localhost:${port}`;
    const isLocal = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
    const primaryLanUrl = ips.length ? `http://${ips[0]}:${port}` : `http://${hostHeader}`;
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const publicUrl = isLocal ? primaryLanUrl : `${proto}://${hostHeader}`;
    const qrDataUrl = await QRCode.toDataURL(publicUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#8B1E24', light: '#FFFBF5' },
    });
    res.json({
      driver: getDriverName(),
      public_url: publicUrl,
      admin_url: `${publicUrl}/admin`,
      lan_urls: ips.map((ip) => `http://${ip}:${port}`),
      qr_data_url: qrDataUrl,
    });
  })
);

// Short wa.link-style redirect (/wa) -> WhatsApp toko
app.get(
  '/wa',
  asyncHandler(async (req, res) => {
    const settings = await getPublicSettings();
    let digits = String(settings.whatsapp || '083191379568').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8')) digits = '62' + digits;
    const text = String(
      req.query.text || 'Halo dapyur.salma! Saya ingin pesan camilan.'
    );
    res.redirect(302, `https://wa.me/${digits}?text=${encodeURIComponent(text)}`);
  })
);

// Static assets (images, manifest, sw)
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
}

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Error handler
app.use((err, req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Terjadi kesalahan server',
    code: err.code || undefined,
  });
});

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

if (!process.env.VERCEL && !process.env.DISABLE_LISTEN) {
  app.listen(PORT, HOST, async () => {
    const ips = getLanAddresses();
    const driver = getDriverName();
    console.log(`\n=== dapyur.salma POS & Order App (${driver.toUpperCase()}) ===`);
    console.log(`Lokal  : http://localhost:${PORT}`);
    for (const ip of ips) {
      console.log(`HP/WiFi: http://${ip}:${PORT}`);
    }
    try {
      const health = await checkSchemaReady();
      if (!health.schema_ready) {
        console.log(`PERHATIAN: Tabel Supabase belum dibuat! Jalankan supabase/schema.sql di SQL Editor.`);
      } else {
        console.log(`Database siap! Portal Kasir/Admin: /admin`);
      }
    } catch (err) {
      console.log(`Status DB: ${err.message}`);
    }
    console.log('');
  });
}

export default app;
