import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  aggregateFinanceReport,
  formatMenuRow,
  hydrateOrder,
  localDateString,
  slugify,
} from '../utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createSqliteAdapter() {
  const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '..', '..', 'data');
  const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'dapyur_salma.db');

  fs.mkdirSync(DATA_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL,
      cost_price INTEGER NOT NULL DEFAULT 0,
      price_note TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      variants_json TEXT NOT NULL DEFAULT '[]',
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      stock INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('customer', 'kasir')),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      fulfillment_type TEXT NOT NULL DEFAULT 'ambil',
      delivery_address TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'Tunai',
      payment_status TEXT NOT NULL DEFAULT 'belum_bayar' CHECK(payment_status IN ('belum_bayar', 'lunas')),
      order_status TEXT NOT NULL DEFAULT 'baru' CHECK(order_status IN ('baru', 'diproses', 'siap', 'selesai', 'dibatalkan')),
      subtotal INTEGER NOT NULL DEFAULT 0,
      discount INTEGER NOT NULL DEFAULT 0,
      delivery_fee INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      total_hpp INTEGER NOT NULL DEFAULT 0,
      cash_received INTEGER NOT NULL DEFAULT 0,
      change_amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_id INTEGER REFERENCES menus(id) ON DELETE SET NULL,
      menu_name TEXT NOT NULL,
      variant TEXT NOT NULL DEFAULT '',
      unit_price INTEGER NOT NULL,
      unit_hpp INTEGER NOT NULL DEFAULT 0,
      qty INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      line_hpp INTEGER NOT NULL DEFAULT 0,
      item_note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('pemasukan', 'pengeluaran')),
      category TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Tunai',
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      is_auto INTEGER NOT NULL DEFAULT 0,
      entry_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  const defaultSettings = {
    store_name: 'dapyur.salma',
    store_handle: '@dapyursalma',
    tagline: 'Pasangan Sempurna untuk Camilan Anda',
    whatsapp: '083191379568',
    staff_pin: '9568',
    is_open: '1',
    auto_record_hpp: '1',
    qris_note: 'Scan QRIS DAPYURSALMA di bawah ini, lalu kirim bukti pembayaran via WhatsApp 083191379568.',
    qris_image_url: '/images/qris-dapyursalma.jpg',
    bank_info: 'Transfer / E-Wallet: Hubungi WhatsApp 083191379568 (dapat diubah di Pengaturan)',
    store_address: 'Dapyur Salma Homemade Kitchen',
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const menuCount = db.prepare('SELECT COUNT(*) AS count FROM menus').get().count;
  if (menuCount === 0) {
    const insertMenu = db.prepare(`
      INSERT INTO menus (
        name, slug, category, description, price, cost_price,
        price_note, image_url, variants_json, is_best_seller, is_available, stock, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?)
    `);
    const initialMenus = [
      ['Cireng Ayam Suwir Kemangi Pedas (Syireng)', 'cireng-ayam-suwir-kemangi', 'Cireng & Gurih', 'Best seller terjual 1.500+ pcs! Cireng renyah isi ayam suwir pedas wangi kemangi. Tersedia matang siap santap atau mentah isi 9 pcs/box.', 15000, 8000, 'Harga sementara — sesuaikan di menu Kelola', '/images/menu-cireng.jpg', '["Matang - Pedas Sedang","Matang - Extra Pedas","Mentah / Frozen (Isi 9 pcs)"]', 1, 1],
      ['Pisang Kembung Glaze (Pismbung)', 'pisang-kembung-glaze', 'Pisang & Manis', 'Pisang goreng renyah berbentuk bulat gigit dengan balutan glaze lumer melimpah. Bisa pilih 1 rasa atau mix 2 rasa dalam box.', 12000, 6000, 'Harga sementara — sesuaikan di menu Kelola', '/images/menu-pismbung.jpg', '["Coklat","Matcha","Tiramisu","Cookies & Cream","Mix Coklat + Matcha"]', 1, 2],
      ['Kimbab Seribuan', 'kimbab-seribuan', 'Kimbab & Snack', 'Nasi gulung nori isi sosis dan sayuran berbumbu lengkap dengan saus sambal & mayones. Cocok untuk camilan harian maupun Jumat Berkah.', 1000, 550, 'Sesuai IG: seribuan (Rp 1.000/pc)', '/images/menu-kimbab.jpg', '["Original (Mayones + Saus)","Tanpa Pedas (Mayones Saja)"]', 0, 3],
      ['Bolu Pisang Coklat', 'bolu-pisang-coklat', 'Kue & Bolu', 'Bolu pisang coklat homemade lembut dengan topping irisan pisang karamel dan potongan coklat manis.', 35000, 18000, 'Harga sementara — sesuaikan di menu Kelola', '/images/menu-bolu.jpg', '["1 Loyang Utuh","Setengah Loyang"]', 0, 4],
    ];
    for (const m of initialMenus) insertMenu.run(...m);
  }

  function withTransaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw err;
    }
  }

  function getAllSettingsSync() {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const obj = {};
    for (const r of rows) obj[r.key] = r.value;
    return obj;
  }

  function hydrateSync(row) {
    if (!row) return null;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(row.id);
    return hydrateOrder(row, items);
  }

  function syncOrderFinanceSync(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return;
    db.prepare('DELETE FROM finance_entries WHERE order_id = ? AND is_auto = 1').run(orderId);
    if (order.payment_status === 'lunas' && order.order_status !== 'dibatalkan') {
      const entryDate = String(order.created_at || '').slice(0, 10) || localDateString();
      const category = order.source === 'kasir' ? 'Penjualan Kasir' : 'Order Online';
      db.prepare(`
        INSERT INTO finance_entries (
          type, category, amount, description, payment_method, order_id, is_auto, entry_date
        ) VALUES ('pemasukan', ?, ?, ?, ?, ?, 1, ?)
      `).run(category, Number(order.total), `Penjualan #${order.order_code} (${order.customer_name})`, order.payment_method, order.id, entryDate);

      const settings = getAllSettingsSync();
      if (settings.auto_record_hpp === '1' && Number(order.total_hpp) > 0) {
        db.prepare(`
          INSERT INTO finance_entries (
            type, category, amount, description, payment_method, order_id, is_auto, entry_date
          ) VALUES ('pengeluaran', 'Modal / HPP', ?, ?, ?, ?, 1, ?)
        `).run(Number(order.total_hpp), `Modal bahan (HPP) #${order.order_code}`, order.payment_method, order.id, entryDate);
      }
    }
  }

  function adjustStockSync(orderId, direction) {
    const items = db.prepare('SELECT menu_id, qty FROM order_items WHERE order_id = ?').all(orderId);
    for (const item of items) {
      if (!item.menu_id) continue;
      const menu = db.prepare('SELECT id, name, stock FROM menus WHERE id = ?').get(item.menu_id);
      if (!menu || menu.stock === null || menu.stock === undefined) continue;
      const nextStock = Number(menu.stock) + direction * Number(item.qty);
      if (nextStock < 0) {
        throw Object.assign(new Error(`Stok "${menu.name}" tinggal ${menu.stock}`), { status: 400 });
      }
      db.prepare("UPDATE menus SET stock = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(nextStock, menu.id);
    }
  }

  return {
    driver: 'sqlite',
    async checkSchemaReady() {
      return { ok: true, schema_ready: true };
    },
    async getAllSettings() {
      return getAllSettingsSync();
    },
    async updateSettings(updates, allowedKeys) {
      const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      withTransaction(() => {
        for (const key of allowedKeys) {
          if (updates[key] === undefined) continue;
          let val = String(updates[key]).trim();
          if (key === 'staff_pin' && !/^\d{4,8}$/.test(val)) {
            throw Object.assign(new Error('PIN Kasir harus 4 sampai 8 digit angka'), { status: 400 });
          }
          if (key === 'is_open' || key === 'auto_record_hpp') {
            val = val === '1' || val === 'true' ? '1' : '0';
          }
          upsert.run(key, val);
        }
      });
      return getAllSettingsSync();
    },
    async listMenus({ includeUnavailable = false } = {}) {
      const sql = includeUnavailable
        ? 'SELECT * FROM menus ORDER BY sort_order ASC, id ASC'
        : 'SELECT * FROM menus WHERE is_available = 1 ORDER BY sort_order ASC, id ASC';
      return db.prepare(sql).all().map(formatMenuRow);
    },
    async getMenuById(id) {
      return formatMenuRow(db.prepare('SELECT * FROM menus WHERE id = ?').get(id));
    },
    async createMenu(data) {
      const name = String(data.name || '').trim();
      if (!name) throw Object.assign(new Error('Nama menu wajib diisi'), { status: 400 });
      const baseSlug = slugify(name);
      const existing = db.prepare('SELECT id FROM menus WHERE slug = ?').get(baseSlug);
      const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;
      const stock = data.stock === '' || data.stock === null || data.stock === undefined ? null : Math.max(0, Math.round(Number(data.stock)));
      const variants = Array.isArray(data.variants) ? data.variants.map((v) => String(v).trim()).filter(Boolean) : [];
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menus').get().m;
      const res = db.prepare(`
        INSERT INTO menus (
          name, slug, category, description, price, cost_price,
          price_note, image_url, variants_json, is_best_seller, is_available, stock, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, slug, String(data.category || 'Camilan').trim() || 'Camilan', String(data.description || '').trim(), Math.max(0, Math.round(Number(data.price) || 0)), Math.max(0, Math.round(Number(data.cost_price) || 0)), String(data.price_note || '').trim(), String(data.image_url || '').trim(), JSON.stringify(variants), data.is_best_seller ? 1 : 0, data.is_available === false ? 0 : 1, stock, Number.isFinite(Number(data.sort_order)) ? Number(data.sort_order) : maxSort + 1);
      return formatMenuRow(db.prepare('SELECT * FROM menus WHERE id = ?').get(res.lastInsertRowid));
    },
    async updateMenu(id, data) {
      const current = db.prepare('SELECT * FROM menus WHERE id = ?').get(id);
      if (!current) throw Object.assign(new Error('Menu tidak ditemukan'), { status: 404 });
      const name = data.name !== undefined ? String(data.name).trim() : current.name;
      if (!name) throw Object.assign(new Error('Nama menu wajib diisi'), { status: 400 });
      const stock = data.stock !== undefined ? (data.stock === '' || data.stock === null ? null : Math.max(0, Math.round(Number(data.stock)))) : current.stock;
      const variantsJson = data.variants !== undefined ? JSON.stringify((Array.isArray(data.variants) ? data.variants : []).map((v) => String(v).trim()).filter(Boolean)) : current.variants_json;
      db.prepare(`
        UPDATE menus SET name=?, category=?, description=?, price=?, cost_price=?, price_note=?, image_url=?, variants_json=?, is_best_seller=?, is_available=?, stock=?, updated_at=datetime('now','localtime') WHERE id=?
      `).run(name, data.category !== undefined ? String(data.category).trim() || 'Camilan' : current.category, data.description !== undefined ? String(data.description).trim() : current.description, data.price !== undefined ? Math.max(0, Math.round(Number(data.price) || 0)) : current.price, data.cost_price !== undefined ? Math.max(0, Math.round(Number(data.cost_price) || 0)) : current.cost_price, data.price_note !== undefined ? String(data.price_note).trim() : current.price_note, data.image_url !== undefined ? String(data.image_url).trim() : current.image_url, variantsJson, data.is_best_seller !== undefined ? (data.is_best_seller ? 1 : 0) : current.is_best_seller, data.is_available !== undefined ? (data.is_available ? 1 : 0) : current.is_available, stock, id);
      return formatMenuRow(db.prepare('SELECT * FROM menus WHERE id = ?').get(id));
    },
    async deleteMenu(id) {
      const res = db.prepare('DELETE FROM menus WHERE id = ?').run(id);
      if (res.changes === 0) throw Object.assign(new Error('Menu tidak ditemukan'), { status: 404 });
    },
    async getOrderById(id) {
      return hydrateSync(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
    },
    async getOrderByCode(code) {
      return hydrateSync(db.prepare('SELECT * FROM orders WHERE order_code = ?').get(code));
    },
    async listOrders({ status, source, date, limit = 100 } = {}) {
      const conditions = [];
      const params = [];
      if (status && status !== 'semua') { conditions.push('order_status = ?'); params.push(status); }
      if (source && source !== 'semua') { conditions.push('source = ?'); params.push(source); }
      if (date) { conditions.push('substr(created_at, 1, 10) = ?'); params.push(date); }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      return db.prepare(`SELECT * FROM orders ${where} ORDER BY id DESC LIMIT ?`).all(...params, Math.min(300, Math.max(1, Number(limit) || 100))).map(hydrateSync);
    },
    async createOrder(payload) {
      const source = payload.source === 'kasir' ? 'kasir' : 'customer';
      const rawItems = Array.isArray(payload.items) ? payload.items : [];
      if (rawItems.length === 0) throw Object.assign(new Error('Keranjang pesanan masih kosong'), { status: 400 });
      const customerName = String(payload.customer_name || '').trim() || (source === 'kasir' ? 'Pelanggan Umum' : '');
      if (!customerName) throw Object.assign(new Error('Nama pemesan wajib diisi'), { status: 400 });
      const customerPhone = String(payload.customer_phone || '').trim();
      if (source === 'customer' && !customerPhone) throw Object.assign(new Error('Nomor WhatsApp pemesan wajib diisi'), { status: 400 });
      const fulfillmentType = ['ambil', 'antar', 'tempat'].includes(payload.fulfillment_type) ? payload.fulfillment_type : 'ambil';
      const deliveryAddress = String(payload.delivery_address || '').trim();
      if (source === 'customer' && fulfillmentType === 'antar' && !deliveryAddress) throw Object.assign(new Error('Alamat pengantaran wajib diisi'), { status: 400 });
      const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(payload.payment_method) ? payload.payment_method : 'Tunai';

      return withTransaction(() => {
        const settings = getAllSettingsSync();
        if (source === 'customer' && settings.is_open !== '1') throw Object.assign(new Error('Maaf, toko sedang tutup sementara'), { status: 400 });
        let subtotal = 0;
        let totalHpp = 0;
        const preparedItems = [];
        for (const reqItem of rawItems) {
          const qty = Math.max(1, Math.round(Number(reqItem.qty) || 0));
          const menu = db.prepare('SELECT * FROM menus WHERE id = ?').get(Number(reqItem.menu_id));
          if (!menu) throw Object.assign(new Error('Salah satu menu tidak ditemukan'), { status: 400 });
          if (source === 'customer' && !menu.is_available) throw Object.assign(new Error(`Menu "${menu.name}" sedang habis/tidak tersedia`), { status: 400 });
          if (menu.stock !== null && menu.stock !== undefined && Number(menu.stock) < qty) throw Object.assign(new Error(`Stok "${menu.name}" hanya tersisa ${menu.stock}`), { status: 400 });
          const unitPrice = Number(menu.price);
          const unitHpp = Number(menu.cost_price || 0);
          subtotal += unitPrice * qty;
          totalHpp += unitHpp * qty;
          preparedItems.push({ menu_id: menu.id, menu_name: menu.name, variant: String(reqItem.variant || '').trim(), unit_price: unitPrice, unit_hpp: unitHpp, qty, line_total: unitPrice * qty, line_hpp: unitHpp * qty, item_note: String(reqItem.item_note || '').trim() });
        }
        const discount = source === 'kasir' ? Math.min(subtotal, Math.max(0, Math.round(Number(payload.discount) || 0))) : 0;
        const deliveryFee = source === 'kasir' ? Math.max(0, Math.round(Number(payload.delivery_fee) || 0)) : 0;
        const total = Math.max(0, subtotal - discount + deliveryFee);
        const paymentStatus = source === 'kasir' ? (payload.payment_status === 'belum_bayar' ? 'belum_bayar' : 'lunas') : 'belum_bayar';
        const orderStatus = source === 'kasir' ? (['baru', 'diproses', 'siap', 'selesai'].includes(payload.order_status) ? payload.order_status : 'selesai') : 'baru';
        const cashReceived = source === 'kasir' && paymentMethod === 'Tunai' ? Math.max(0, Math.round(Number(payload.cash_received) || total)) : (paymentStatus === 'lunas' ? total : 0);
        const changeAmount = paymentMethod === 'Tunai' && cashReceived >= total ? cashReceived - total : 0;
        const now = new Date();
        const prefix = `DS-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-`;
        const latest = db.prepare('SELECT order_code FROM orders WHERE order_code LIKE ? ORDER BY id DESC LIMIT 1').get(`${prefix}%`);
        const seq = latest?.order_code ? (Number(latest.order_code.slice(prefix.length)) || 0) + 1 : 1;
        const orderCode = `${prefix}${String(seq).padStart(3, '0')}`;
        const orderRes = db.prepare(`INSERT INTO orders (order_code, source, customer_name, customer_phone, fulfillment_type, delivery_address, notes, payment_method, payment_status, order_status, subtotal, discount, delivery_fee, total, total_hpp, cash_received, change_amount) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(orderCode, source, customerName, customerPhone, fulfillmentType, deliveryAddress, String(payload.notes || '').trim(), paymentMethod, paymentStatus, orderStatus, subtotal, discount, deliveryFee, total, totalHpp, cashReceived, changeAmount);
        const orderId = orderRes.lastInsertRowid;
        const insertItem = db.prepare('INSERT INTO order_items (order_id, menu_id, menu_name, variant, unit_price, unit_hpp, qty, line_total, line_hpp, item_note) VALUES (?,?,?,?,?,?,?,?,?,?)');
        for (const it of preparedItems) insertItem.run(orderId, it.menu_id, it.menu_name, it.variant, it.unit_price, it.unit_hpp, it.qty, it.line_total, it.line_hpp, it.item_note);
        adjustStockSync(orderId, -1);
        syncOrderFinanceSync(orderId);
        return hydrateSync(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));
      });
    },
    async updateOrder(id, updates) {
      return withTransaction(() => {
        const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
        if (!existing) throw Object.assign(new Error('Pesanan tidak ditemukan'), { status: 404 });
        const nextOrderStatus = ['baru', 'diproses', 'siap', 'selesai', 'dibatalkan'].includes(updates.order_status) ? updates.order_status : existing.order_status;
        const nextPaymentStatus = ['belum_bayar', 'lunas'].includes(updates.payment_status) ? updates.payment_status : existing.payment_status;
        const nextPaymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(updates.payment_method) ? updates.payment_method : existing.payment_method;
        let cashReceived = existing.cash_received;
        let changeAmount = existing.change_amount;
        if (updates.cash_received !== undefined) {
          cashReceived = Math.max(0, Math.round(Number(updates.cash_received) || 0));
          changeAmount = nextPaymentMethod === 'Tunai' && cashReceived >= existing.total ? cashReceived - existing.total : 0;
        } else if (nextPaymentStatus === 'lunas' && existing.cash_received === 0) {
          cashReceived = existing.total;
          changeAmount = 0;
        }
        const wasCancelled = existing.order_status === 'dibatalkan';
        const willCancel = nextOrderStatus === 'dibatalkan';
        if (!wasCancelled && willCancel) adjustStockSync(id, 1);
        else if (wasCancelled && !willCancel) adjustStockSync(id, -1);
        db.prepare(`UPDATE orders SET order_status=?, payment_status=?, payment_method=?, cash_received=?, change_amount=?, updated_at=datetime('now','localtime') WHERE id=?`).run(nextOrderStatus, nextPaymentStatus, nextPaymentMethod, cashReceived, changeAmount, id);
        syncOrderFinanceSync(id);
        return hydrateSync(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
      });
    },
    async createFinanceEntry(data) {
      const type = data.type === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
      const amount = Math.round(Number(data.amount) || 0);
      if (amount <= 0) throw Object.assign(new Error('Nominal harus lebih dari Rp 0'), { status: 400 });
      const description = String(data.description || '').trim();
      if (!description) throw Object.assign(new Error('Keterangan transaksi wajib diisi'), { status: 400 });
      const category = String(data.category || (type === 'pemasukan' ? 'Pemasukan Lain' : 'Belanja Bahan')).trim();
      const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(data.payment_method) ? data.payment_method : 'Tunai';
      const entryDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.entry_date || '')) ? String(data.entry_date) : localDateString();
      const res = db.prepare(`INSERT INTO finance_entries (type, category, amount, description, payment_method, order_id, is_auto, entry_date) VALUES (?, ?, ?, ?, ?, NULL, 0, ?)`).run(type, category, amount, description, paymentMethod, entryDate);
      const row = db.prepare('SELECT * FROM finance_entries WHERE id = ?').get(res.lastInsertRowid);
      return { ...row, amount: Number(row.amount), is_auto: Boolean(row.is_auto) };
    },
    async deleteFinanceEntry(id) {
      const row = db.prepare('SELECT * FROM finance_entries WHERE id = ?').get(id);
      if (!row) throw Object.assign(new Error('Catatan keuangan tidak ditemukan'), { status: 404 });
      if (row.is_auto) throw Object.assign(new Error('Catatan otomatis dari penjualan tidak dapat dihapus langsung; ubah status order jika dibatalkan.'), { status: 400 });
      db.prepare('DELETE FROM finance_entries WHERE id = ?').run(id);
    },
    async getFinanceReport({ from, to, type } = {}) {
      const conds = [];
      const params = [];
      if (from) { conds.push('entry_date >= ?'); params.push(from); }
      if (to) { conds.push('entry_date <= ?'); params.push(to); }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const allEntries = db.prepare(`SELECT * FROM finance_entries ${where} ORDER BY entry_date DESC, id DESC`).all(...params).map((e) => ({ ...e, amount: Number(e.amount), is_auto: Boolean(e.is_auto) }));
      const oConds = ["order_status != 'dibatalkan'"];
      const oParams = [];
      if (from) { oConds.push('substr(created_at, 1, 10) >= ?'); oParams.push(from); }
      if (to) { oConds.push('substr(created_at, 1, 10) <= ?'); oParams.push(to); }
      const allOrders = db.prepare(`SELECT * FROM orders WHERE ${oConds.join(' AND ')}`).all(...oParams).map(hydrateSync);
      const paidOrders = allOrders.filter((o) => o.payment_status === 'lunas');
      const aggregated = aggregateFinanceReport({ entries: allEntries, paidOrders, pendingOrdersCount: allOrders.filter((o) => o.payment_status === 'belum_bayar').length, totalOrdersCount: allOrders.length });
      const filtered = type === 'pemasukan' || type === 'pengeluaran' ? allEntries.filter((e) => e.type === type) : allEntries;
      return { ...aggregated, entries: filtered.slice(0, 300) };
    },
  };
}
