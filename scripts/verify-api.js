import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate regression verification in temp SQLite database so live Supabase data stays untouched
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dapyur-verify-'));
process.env.DB_DRIVER = 'sqlite';
process.env.DATA_DIR = tmpDir;
process.env.DB_PATH = path.join(tmpDir, 'test.db');
process.env.DISABLE_LISTEN = '1';

const { default: app } = await import('../server/index.js');
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const { port } = server.address();
const BASE = `http://127.0.0.1:${port}`;
const PIN = '9568';

async function apiFetch(p, opts = {}) {
  const res = await fetch(`${BASE}${p}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  // 1. Bootstrap returns seeded menus & public settings without exposing staff_pin
  const boot = await apiFetch('/api/bootstrap');
  assert.equal(boot.status, 200);
  assert.equal(boot.data.menus.length, 4);
  assert.equal(boot.data.settings.staff_pin, undefined);
  assert.equal(boot.data.settings.whatsapp, '083191379568');

  // 2. Staff endpoints reject missing/wrong PIN and accept 9568
  const unauth = await apiFetch('/api/orders');
  assert.equal(unauth.status, 401);
  const oldPin = await apiFetch('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ pin: '1234' }),
  });
  assert.equal(oldPin.status, 401);
  const validPin = await apiFetch('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ pin: PIN }),
  });
  assert.equal(validPin.status, 200);

  // 3. Customer places an order -> saved as belum_bayar, baru, does NOT hit finance yet
  const cireng = boot.data.menus.find((m) => m.slug === 'cireng-ayam-suwir-kemangi');
  assert.ok(cireng);
  const custOrder = await apiFetch('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      source: 'customer',
      customer_name: 'Siti',
      customer_phone: '081234567890',
      fulfillment_type: 'ambil',
      payment_method: 'QRIS',
      items: [{ menu_id: cireng.id, variant: 'Matang - Extra Pedas', qty: 2 }],
    }),
  });
  assert.equal(custOrder.status, 201);
  assert.equal(custOrder.data.order.total, cireng.price * 2);
  assert.equal(custOrder.data.order.payment_status, 'belum_bayar');

  // Track order publicly
  const tracked = await apiFetch(`/api/orders/track/${custOrder.data.order.order_code}`);
  assert.equal(tracked.status, 200);
  assert.equal(tracked.data.order.customer_name, 'Siti');

  // 4. Kasir marks customer order Lunas -> auto records Pemasukan + auto HPP Pengeluaran
  const paidRes = await apiFetch(`/api/orders/${custOrder.data.order.id}`, {
    method: 'PATCH',
    headers: { 'x-staff-pin': PIN },
    body: JSON.stringify({ payment_status: 'lunas', order_status: 'diproses' }),
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.data.order.payment_status, 'lunas');

  // 5. Kasir POS creates direct sale
  const kimbab = boot.data.menus.find((m) => m.slug === 'kimbab-seribuan');
  const posRes = await apiFetch('/api/orders', {
    method: 'POST',
    headers: { 'x-staff-pin': PIN },
    body: JSON.stringify({
      source: 'kasir',
      customer_name: 'Budi',
      payment_method: 'Tunai',
      cash_received: 20000,
      items: [{ menu_id: kimbab.id, qty: 10 }],
    }),
  });
  assert.equal(posRes.status, 201);
  assert.equal(posRes.data.order.total, 10000);
  assert.equal(posRes.data.order.change_amount, 10000);

  // 6. Add manual expense
  const expRes = await apiFetch('/api/finance', {
    method: 'POST',
    headers: { 'x-staff-pin': PIN },
    body: JSON.stringify({
      type: 'pengeluaran',
      category: 'Belanja Bahan',
      amount: 12000,
      description: 'Beli minyak goreng & kemangi',
    }),
  });
  assert.equal(expRes.status, 201);

  // 7. Verify finance summary totals
  const fin = await apiFetch('/api/finance', {
    headers: { 'x-staff-pin': PIN },
  });
  assert.equal(fin.status, 200);
  const expectedIncome = cireng.price * 2 + 10000;
  const expectedHpp = cireng.cost_price * 2 + kimbab.cost_price * 10;
  assert.equal(fin.data.summary.total_pemasukan, expectedIncome);
  assert.equal(fin.data.summary.total_hpp_tercatat, expectedHpp);
  assert.equal(fin.data.summary.total_pengeluaran_operasional, 12000);
  assert.equal(fin.data.summary.total_pengeluaran, expectedHpp + 12000);
  assert.equal(fin.data.summary.laba_bersih, expectedIncome - (expectedHpp + 12000));

  // 8. Cancelling an order removes auto finance entries cleanly
  const cancelRes = await apiFetch(`/api/orders/${custOrder.data.order.id}`, {
    method: 'PATCH',
    headers: { 'x-staff-pin': PIN },
    body: JSON.stringify({ order_status: 'dibatalkan' }),
  });
  assert.equal(cancelRes.status, 200);

  const finAfterCancel = await apiFetch('/api/finance', {
    headers: { 'x-staff-pin': PIN },
  });
  assert.equal(finAfterCancel.data.summary.total_pemasukan, 10000);

  // 9. Share QR endpoint works
  const shareRes = await apiFetch('/api/share-info', {
    headers: { 'x-staff-pin': PIN },
  });
  assert.equal(shareRes.status, 200);
  assert.ok(shareRes.data.qr_data_url.startsWith('data:image/png;base64,'));

  console.log('ALL API & BUSINESS LOGIC VERIFICATION CHECKS PASSED!');
  await new Promise((resolve) => server.close(resolve));
} catch (err) {
  console.error('VERIFICATION FAILED:', err);
  await new Promise((resolve) => server.close(resolve));
  process.exitCode = 1;
} finally {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error on Windows if handle still open before exit
  }
}
