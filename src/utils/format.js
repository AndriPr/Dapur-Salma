export function formatRp(amount) {
  const num = Math.round(Number(amount) || 0);
  return 'Rp ' + num.toLocaleString('id-ID');
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function monthStartISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function formatDateTime(str) {
  if (!str) return '-';
  const normalized = str.includes('T') ? str : str.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-');
  if (!d) return isoDate;
  return `${d}/${m}`;
}

export function normalizeWaPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

export function buildWhatsAppChatUrl(storeWa, text) {
  const phone = normalizeWaPhone(storeWa || '083191379568');
  const msg = text || 'Halo dapyur.salma! Saya ingin pesan camilan.';
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppDraftUrl(
  storeWa,
  {
    customerName,
    customerPhone,
    fulfillmentType,
    deliveryAddress,
    paymentMethod,
    notes,
    cart,
    total,
  }
) {
  const phone = normalizeWaPhone(storeWa || '083191379568');
  const fulfillmentMap = {
    ambil: 'Ambil Sendiri',
    antar: 'Diantar (COD/Kurir)',
    tempat: 'Makan di Tempat',
  };
  const lines = ['Halo *dapyur.salma*! Berikut rekapan pesanan saya:'];
  if (customerName) lines.push(`Nama: ${customerName}`);
  if (customerPhone) lines.push(`No. WA: ${customerPhone}`);
  lines.push(`Metode: ${fulfillmentMap[fulfillmentType] || fulfillmentType}`);
  if (fulfillmentType === 'antar' && deliveryAddress) {
    lines.push(`Alamat: ${deliveryAddress}`);
  }
  lines.push('', '*Detail Pesanan:*');
  for (const it of cart || []) {
    const varTxt = it.variant ? ` (${it.variant})` : '';
    const noteTxt = it.item_note ? ` [${it.item_note}]` : '';
    lines.push(`• ${it.qty}x ${it.name}${varTxt}${noteTxt} = ${formatRp(it.price * it.qty)}`);
  }
  lines.push('', `*Total Bayar: ${formatRp(total)}*`, `Pembayaran: ${paymentMethod}`);
  if (notes) lines.push(`Catatan: ${notes}`);
  if (paymentMethod === 'QRIS' || paymentMethod === 'Transfer') {
    lines.push('', '_(Saya lampirkan bukti pembayarannya di chat ini ya Kak)_');
  }
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppOrderUrl(storeWa, order) {
  const phone = normalizeWaPhone(storeWa || '083191379568');
  const fulfillmentMap = {
    ambil: 'Ambil Sendiri',
    antar: 'Diantar',
    tempat: 'Makan di Tempat',
  };
  const lines = [
    `Halo *dapyur.salma*! Saya baru saja order melalui web:`,
    `Kode Order: *${order.order_code}*`,
    `Nama: ${order.customer_name}`,
    `Metode: ${fulfillmentMap[order.fulfillment_type] || order.fulfillment_type}`,
  ];
  if (order.delivery_address) {
    lines.push(`Alamat: ${order.delivery_address}`);
  }
  lines.push('', '*Detail Pesanan:*');
  for (const it of order.items || []) {
    const varTxt = it.variant ? ` (${it.variant})` : '';
    const noteTxt = it.item_note ? ` [${it.item_note}]` : '';
    lines.push(`• ${it.qty}x ${it.menu_name}${varTxt}${noteTxt} = ${formatRp(it.line_total)}`);
  }
  lines.push(
    '',
    `*Total: ${formatRp(order.total)}*`,
    `Pembayaran: ${order.payment_method} (${order.payment_status === 'lunas' ? 'Lunas' : 'Belum Bayar'})`
  );
  if (order.notes) {
    lines.push(`Catatan: ${order.notes}`);
  }
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppCustomerReplyUrl(order, storeName = 'dapyur.salma') {
  const phone = normalizeWaPhone(order.customer_phone);
  if (!phone) return '';
  const statusLabels = {
    baru: 'sudah kami terima dan sedang menunggu konfirmasi',
    diproses: 'sedang kami buat/siapkan',
    siap: 'sudah SIAP diambil/diantar',
    selesai: 'sudah selesai. Terima kasih sudah jajan di ' + storeName,
    dibatalkan: 'dibatalkan',
  };
  const msg = [
    `Halo Kak *${order.customer_name}* 👋`,
    `Pesanan *#${order.order_code}* di *${storeName}* ${statusLabels[order.order_status] || order.order_status}.`,
    `Total: *${formatRp(order.total)}* (${order.payment_status === 'lunas' ? 'Lunas' : 'Belum Bayar - ' + order.payment_method})`,
  ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export const ORDER_STATUS_META = {
  baru: { label: 'Baru Masuk', color: 'badge-amber' },
  diproses: { label: 'Diproses', color: 'badge-blue' },
  siap: { label: 'Siap Ambil/Antar', color: 'badge-purple' },
  selesai: { label: 'Selesai', color: 'badge-green' },
  dibatalkan: { label: 'Dibatalkan', color: 'badge-red' },
};

export const PAYMENT_STATUS_META = {
  belum_bayar: { label: 'Belum Bayar', color: 'badge-amber' },
  lunas: { label: 'Lunas', color: 'badge-green' },
};
