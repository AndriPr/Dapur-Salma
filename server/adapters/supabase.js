import { createClient } from '@supabase/supabase-js';
import {
  aggregateFinanceReport,
  formatMenuRow,
  hydrateOrder,
  localDateString,
  slugify,
} from '../utils.js';

function mapSupabaseError(error) {
  if (!error) return null;
  const msg = String(error.message || '');
  if (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  ) {
    return Object.assign(
      new Error('Tabel Supabase belum dibuat. Jalankan file supabase/schema.sql di SQL Editor Supabase.'),
      { status: 503, code: 'SCHEMA_NOT_READY' }
    );
  }
  return Object.assign(new Error(msg || 'Supabase database error'), {
    status: error.status || 500,
    code: error.code,
  });
}

function unwrap({ data, error }) {
  if (error) throw mapSupabaseError(error);
  return data;
}

export function createSupabaseAdapter({ url, secretKey }) {
  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  async function checkSchemaReady() {
    const { error } = await supabase.from('settings').select('key').limit(1);
    if (!error) return { ok: true, schema_ready: true };
    const mapped = mapSupabaseError(error);
    if (mapped.code === 'SCHEMA_NOT_READY') {
      return { ok: true, schema_ready: false, message: mapped.message };
    }
    return { ok: false, schema_ready: false, message: mapped.message };
  }

  async function getAllSettings() {
    const rows = unwrap(await supabase.from('settings').select('key, value'));
    const obj = {};
    for (const r of rows || []) obj[r.key] = r.value;
    return obj;
  }

  async function updateSettings(updates, allowedKeys) {
    const upsertRows = [];
    for (const key of allowedKeys) {
      if (updates[key] === undefined) continue;
      let val = String(updates[key]).trim();
      if (key === 'staff_pin' && !/^\d{4,8}$/.test(val)) {
        throw Object.assign(new Error('PIN Kasir harus 4 sampai 8 digit angka'), { status: 400 });
      }
      if (key === 'is_open' || key === 'auto_record_hpp') {
        val = val === '1' || val === 'true' ? '1' : '0';
      }
      upsertRows.push({ key, value: val });
    }
    if (upsertRows.length > 0) {
      unwrap(await supabase.from('settings').upsert(upsertRows, { onConflict: 'key' }));
    }
    return getAllSettings();
  }

  async function listMenus({ includeUnavailable = false } = {}) {
    let query = supabase
      .from('menus')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (!includeUnavailable) {
      query = query.eq('is_available', true);
    }
    const rows = unwrap(await query);
    return (rows || []).map(formatMenuRow);
  }

  async function getMenuById(id) {
    const { data, error } = await supabase
      .from('menus')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return formatMenuRow(data);
  }

  async function createMenu(data) {
    const name = String(data.name || '').trim();
    if (!name) throw Object.assign(new Error('Nama menu wajib diisi'), { status: 400 });

    const baseSlug = slugify(name);
    const { data: existing } = await supabase
      .from('menus')
      .select('id')
      .eq('slug', baseSlug)
      .maybeSingle();
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const { data: maxRows } = await supabase
      .from('menus')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1);
    const maxSort = Number(maxRows?.[0]?.sort_order || 0);

    const stock =
      data.stock === '' || data.stock === null || data.stock === undefined
        ? null
        : Math.max(0, Math.round(Number(data.stock)));
    const variants = Array.isArray(data.variants)
      ? data.variants.map((v) => String(v).trim()).filter(Boolean)
      : [];

    const row = unwrap(
      await supabase
        .from('menus')
        .insert({
          name,
          slug,
          category: String(data.category || 'Camilan').trim() || 'Camilan',
          description: String(data.description || '').trim(),
          price: Math.max(0, Math.round(Number(data.price) || 0)),
          cost_price: Math.max(0, Math.round(Number(data.cost_price) || 0)),
          price_note: String(data.price_note || '').trim(),
          image_url: String(data.image_url || '').trim(),
          variants_json: JSON.stringify(variants),
          is_best_seller: Boolean(data.is_best_seller),
          is_available: data.is_available === false ? false : true,
          stock,
          sort_order: Number.isFinite(Number(data.sort_order))
            ? Number(data.sort_order)
            : maxSort + 1,
        })
        .select('*')
        .single()
    );
    return formatMenuRow(row);
  }

  async function updateMenu(id, data) {
    const current = await getMenuById(id);
    if (!current) throw Object.assign(new Error('Menu tidak ditemukan'), { status: 404 });

    const name = data.name !== undefined ? String(data.name).trim() : current.name;
    if (!name) throw Object.assign(new Error('Nama menu wajib diisi'), { status: 400 });

    const patch = {
      name,
      category:
        data.category !== undefined
          ? String(data.category).trim() || 'Camilan'
          : current.category,
      description:
        data.description !== undefined
          ? String(data.description).trim()
          : current.description,
      price:
        data.price !== undefined
          ? Math.max(0, Math.round(Number(data.price) || 0))
          : current.price,
      cost_price:
        data.cost_price !== undefined
          ? Math.max(0, Math.round(Number(data.cost_price) || 0))
          : current.cost_price,
      price_note:
        data.price_note !== undefined
          ? String(data.price_note).trim()
          : current.price_note,
      image_url:
        data.image_url !== undefined
          ? String(data.image_url).trim()
          : current.image_url,
      is_best_seller:
        data.is_best_seller !== undefined
          ? Boolean(data.is_best_seller)
          : current.is_best_seller,
      is_available:
        data.is_available !== undefined
          ? Boolean(data.is_available)
          : current.is_available,
      updated_at: new Date().toISOString(),
    };

    if (data.stock !== undefined) {
      patch.stock =
        data.stock === '' || data.stock === null
          ? null
          : Math.max(0, Math.round(Number(data.stock)));
    }
    if (data.variants !== undefined) {
      const arr = Array.isArray(data.variants)
        ? data.variants.map((v) => String(v).trim()).filter(Boolean)
        : [];
      patch.variants_json = JSON.stringify(arr);
    }

    const updated = unwrap(
      await supabase.from('menus').update(patch).eq('id', id).select('*').single()
    );
    return formatMenuRow(updated);
  }

  async function deleteMenu(id) {
    const deleted = unwrap(
      await supabase.from('menus').delete().eq('id', id).select('id')
    );
    if (!deleted || deleted.length === 0) {
      throw Object.assign(new Error('Menu tidak ditemukan'), { status: 404 });
    }
  }

  async function getOrderById(id) {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return hydrateOrder(data);
  }

  async function getOrderByCode(code) {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('order_code', code)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    return hydrateOrder(data);
  }

  async function listOrders({ status, source, date, limit = 100 } = {}) {
    let query = supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('id', { ascending: false })
      .limit(Math.min(300, Math.max(1, Number(limit) || 100)));

    if (status && status !== 'semua') {
      query = query.eq('order_status', status);
    }
    if (source && source !== 'semua') {
      query = query.eq('source', source);
    }
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const start = new Date(`${date}T00:00:00`).toISOString();
      const end = new Date(`${date}T23:59:59.999`).toISOString();
      query = query.gte('created_at', start).lte('created_at', end);
    }

    const rows = unwrap(await query);
    return (rows || []).map((r) => hydrateOrder(r));
  }

  async function generateOrderCode() {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const prefix = `DS-${yy}${mm}${dd}-`;
    const rows = unwrap(
      await supabase
        .from('orders')
        .select('order_code')
        .like('order_code', `${prefix}%`)
        .order('id', { ascending: false })
        .limit(1)
    );
    let seq = 1;
    if (rows?.[0]?.order_code) {
      const tail = Number(rows[0].order_code.slice(prefix.length));
      if (Number.isFinite(tail)) seq = tail + 1;
    }
    return `${prefix}${String(seq).padStart(3, '0')}`;
  }

  async function syncOrderFinance(order) {
    unwrap(
      await supabase
        .from('finance_entries')
        .delete()
        .eq('order_id', order.id)
        .eq('is_auto', true)
    );

    if (order.payment_status === 'lunas' && order.order_status !== 'dibatalkan') {
      const entryDate = localDateString(
        order.created_at ? new Date(order.created_at) : new Date()
      );
      const category = order.source === 'kasir' ? 'Penjualan Kasir' : 'Order Online';
      const inserts = [
        {
          type: 'pemasukan',
          category,
          amount: Number(order.total),
          description: `Penjualan #${order.order_code} (${order.customer_name})`,
          payment_method: order.payment_method,
          order_id: order.id,
          is_auto: true,
          entry_date: entryDate,
        },
      ];

      const settings = await getAllSettings();
      if (settings.auto_record_hpp === '1' && Number(order.total_hpp) > 0) {
        inserts.push({
          type: 'pengeluaran',
          category: 'Modal / HPP',
          amount: Number(order.total_hpp),
          description: `Modal bahan (HPP) #${order.order_code}`,
          payment_method: order.payment_method,
          order_id: order.id,
          is_auto: true,
          entry_date: entryDate,
        });
      }

      unwrap(await supabase.from('finance_entries').insert(inserts));
    }
  }

  async function adjustStockItems(items, direction) {
    for (const item of items) {
      if (!item.menu_id) continue;
      const delta = direction * Number(item.qty);
      const { error } = await supabase.rpc('adjust_menu_stock', {
        p_menu_id: item.menu_id,
        p_delta: delta,
      });
      if (error) {
        throw Object.assign(
          new Error(error.message || `Stok "${item.menu_name}" tidak mencukupi`),
          { status: 400 }
        );
      }
    }
  }

  async function createOrder(payload) {
    const source = payload.source === 'kasir' ? 'kasir' : 'customer';
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    if (rawItems.length === 0) {
      throw Object.assign(new Error('Keranjang pesanan masih kosong'), { status: 400 });
    }

    const customerName =
      String(payload.customer_name || '').trim() ||
      (source === 'kasir' ? 'Pelanggan Umum' : '');
    if (!customerName) {
      throw Object.assign(new Error('Nama pemesan wajib diisi'), { status: 400 });
    }

    const customerPhone = String(payload.customer_phone || '').trim();
    if (source === 'customer' && !customerPhone) {
      throw Object.assign(new Error('Nomor WhatsApp pemesan wajib diisi'), { status: 400 });
    }

    const fulfillmentType = ['ambil', 'antar', 'tempat'].includes(payload.fulfillment_type)
      ? payload.fulfillment_type
      : 'ambil';
    const deliveryAddress = String(payload.delivery_address || '').trim();
    if (source === 'customer' && fulfillmentType === 'antar' && !deliveryAddress) {
      throw Object.assign(new Error('Alamat pengantaran wajib diisi'), { status: 400 });
    }

    const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(payload.payment_method)
      ? payload.payment_method
      : 'Tunai';

    const settings = await getAllSettings();
    if (source === 'customer' && settings.is_open !== '1') {
      throw Object.assign(new Error('Maaf, toko sedang tutup sementara'), { status: 400 });
    }

    const menuIds = [...new Set(rawItems.map((i) => Number(i.menu_id)).filter(Boolean))];
    const menuRows = unwrap(
      await supabase.from('menus').select('*').in('id', menuIds)
    );
    const menuMap = new Map((menuRows || []).map((m) => [Number(m.id), m]));

    let subtotal = 0;
    let totalHpp = 0;
    const preparedItems = [];

    for (const reqItem of rawItems) {
      const qty = Math.max(1, Math.round(Number(reqItem.qty) || 0));
      const menu = menuMap.get(Number(reqItem.menu_id));
      if (!menu) {
        throw Object.assign(new Error('Salah satu menu tidak ditemukan'), { status: 400 });
      }
      if (source === 'customer' && !menu.is_available) {
        throw Object.assign(
          new Error(`Menu "${menu.name}" sedang habis/tidak tersedia`),
          { status: 400 }
        );
      }
      if (menu.stock !== null && menu.stock !== undefined && Number(menu.stock) < qty) {
        throw Object.assign(
          new Error(`Stok "${menu.name}" hanya tersisa ${menu.stock}`),
          { status: 400 }
        );
      }

      const unitPrice = Number(menu.price);
      const unitHpp = Number(menu.cost_price || 0);
      const lineTotal = unitPrice * qty;
      const lineHpp = unitHpp * qty;
      subtotal += lineTotal;
      totalHpp += lineHpp;

      preparedItems.push({
        menu_id: Number(menu.id),
        menu_name: menu.name,
        variant: String(reqItem.variant || '').trim(),
        unit_price: unitPrice,
        unit_hpp: unitHpp,
        qty,
        line_total: lineTotal,
        line_hpp: lineHpp,
        item_note: String(reqItem.item_note || '').trim(),
      });
    }

    const discount =
      source === 'kasir'
        ? Math.min(subtotal, Math.max(0, Math.round(Number(payload.discount) || 0)))
        : 0;
    const deliveryFee =
      source === 'kasir'
        ? Math.max(0, Math.round(Number(payload.delivery_fee) || 0))
        : 0;
    const total = Math.max(0, subtotal - discount + deliveryFee);

    const paymentStatus =
      source === 'kasir'
        ? payload.payment_status === 'belum_bayar'
          ? 'belum_bayar'
          : 'lunas'
        : 'belum_bayar';

    const orderStatus =
      source === 'kasir'
        ? ['baru', 'diproses', 'siap', 'selesai'].includes(payload.order_status)
          ? payload.order_status
          : 'selesai'
        : 'baru';

    const cashReceived =
      source === 'kasir' && paymentMethod === 'Tunai'
        ? Math.max(0, Math.round(Number(payload.cash_received) || total))
        : paymentStatus === 'lunas'
          ? total
          : 0;
    const changeAmount =
      paymentMethod === 'Tunai' && cashReceived >= total ? cashReceived - total : 0;

    // Deduct stock first atomically before inserting order
    const adjustedItems = [];
    try {
      for (const item of preparedItems) {
        const menu = menuMap.get(item.menu_id);
        if (menu.stock !== null && menu.stock !== undefined) {
          await adjustStockItems([item], -1);
          adjustedItems.push(item);
        }
      }
    } catch (err) {
      if (adjustedItems.length > 0) {
        await adjustStockItems(adjustedItems, 1).catch(() => {});
      }
      throw err;
    }

    const orderCode = await generateOrderCode();
    let insertedOrder;
    try {
      insertedOrder = unwrap(
        await supabase
          .from('orders')
          .insert({
            order_code: orderCode,
            source,
            customer_name: customerName,
            customer_phone: customerPhone,
            fulfillment_type: fulfillmentType,
            delivery_address: deliveryAddress,
            notes: String(payload.notes || '').trim(),
            payment_method: paymentMethod,
            payment_status: paymentStatus,
            order_status: orderStatus,
            subtotal,
            discount,
            delivery_fee: deliveryFee,
            total,
            total_hpp: totalHpp,
            cash_received: cashReceived,
            change_amount: changeAmount,
          })
          .select('*')
          .single()
      );

      unwrap(
        await supabase.from('order_items').insert(
          preparedItems.map((it) => ({
            ...it,
            order_id: insertedOrder.id,
          }))
        )
      );

      await syncOrderFinance(insertedOrder);
    } catch (err) {
      if (insertedOrder?.id) {
        await supabase.from('orders').delete().eq('id', insertedOrder.id);
      }
      if (adjustedItems.length > 0) {
        await adjustStockItems(adjustedItems, 1).catch(() => {});
      }
      throw err;
    }

    return getOrderById(insertedOrder.id);
  }

  async function updateOrder(id, updates) {
    const existing = await getOrderById(id);
    if (!existing) throw Object.assign(new Error('Pesanan tidak ditemukan'), { status: 404 });

    const nextOrderStatus = ['baru', 'diproses', 'siap', 'selesai', 'dibatalkan'].includes(
      updates.order_status
    )
      ? updates.order_status
      : existing.order_status;

    const nextPaymentStatus = ['belum_bayar', 'lunas'].includes(updates.payment_status)
      ? updates.payment_status
      : existing.payment_status;

    const nextPaymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(updates.payment_method)
      ? updates.payment_method
      : existing.payment_method;

    let cashReceived = existing.cash_received;
    let changeAmount = existing.change_amount;
    if (updates.cash_received !== undefined) {
      cashReceived = Math.max(0, Math.round(Number(updates.cash_received) || 0));
      changeAmount =
        nextPaymentMethod === 'Tunai' && cashReceived >= existing.total
          ? cashReceived - existing.total
          : 0;
    } else if (nextPaymentStatus === 'lunas' && existing.cash_received === 0) {
      cashReceived = existing.total;
      changeAmount = 0;
    }

    const wasCancelled = existing.order_status === 'dibatalkan';
    const willCancel = nextOrderStatus === 'dibatalkan';

    if (!wasCancelled && willCancel) {
      await adjustStockItems(existing.items, 1);
    } else if (wasCancelled && !willCancel) {
      await adjustStockItems(existing.items, -1);
    }

    const updatedOrder = unwrap(
      await supabase
        .from('orders')
        .update({
          order_status: nextOrderStatus,
          payment_status: nextPaymentStatus,
          payment_method: nextPaymentMethod,
          cash_received: cashReceived,
          change_amount: changeAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single()
    );

    await syncOrderFinance(updatedOrder);
    return getOrderById(id);
  }

  async function createFinanceEntry(data) {
    const type = data.type === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
    const amount = Math.round(Number(data.amount) || 0);
    if (amount <= 0) {
      throw Object.assign(new Error('Nominal harus lebih dari Rp 0'), { status: 400 });
    }
    const description = String(data.description || '').trim();
    if (!description) {
      throw Object.assign(new Error('Keterangan transaksi wajib diisi'), { status: 400 });
    }
    const category = String(
      data.category || (type === 'pemasukan' ? 'Pemasukan Lain' : 'Belanja Bahan')
    ).trim();
    const paymentMethod = ['Tunai', 'QRIS', 'Transfer'].includes(data.payment_method)
      ? data.payment_method
      : 'Tunai';
    const entryDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.entry_date || ''))
      ? String(data.entry_date)
      : localDateString();

    const row = unwrap(
      await supabase
        .from('finance_entries')
        .insert({
          type,
          category,
          amount,
          description,
          payment_method: paymentMethod,
          order_id: null,
          is_auto: false,
          entry_date: entryDate,
        })
        .select('*')
        .single()
    );

    return { ...row, amount: Number(row.amount), is_auto: Boolean(row.is_auto) };
  }

  async function deleteFinanceEntry(id) {
    const { data: row, error } = await supabase
      .from('finance_entries')
      .select('id, is_auto')
      .eq('id', id)
      .maybeSingle();
    if (error) throw mapSupabaseError(error);
    if (!row) {
      throw Object.assign(new Error('Catatan keuangan tidak ditemukan'), { status: 404 });
    }
    if (row.is_auto) {
      throw Object.assign(
        new Error(
          'Catatan otomatis dari penjualan tidak dapat dihapus langsung; ubah status order jika dibatalkan.'
        ),
        { status: 400 }
      );
    }
    unwrap(await supabase.from('finance_entries').delete().eq('id', id));
  }

  async function getFinanceReport({ from, to, type } = {}) {
    let finQuery = supabase
      .from('finance_entries')
      .select('*')
      .order('entry_date', { ascending: false })
      .order('id', { ascending: false })
      .limit(2000);

    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      finQuery = finQuery.gte('entry_date', from);
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      finQuery = finQuery.lte('entry_date', to);
    }

    let orderQuery = supabase
      .from('orders')
      .select('id, order_status, payment_status, total_hpp, created_at, order_items(menu_name, qty, line_total)')
      .neq('order_status', 'dibatalkan')
      .limit(2000);

    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      orderQuery = orderQuery.gte('created_at', new Date(`${from}T00:00:00`).toISOString());
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      orderQuery = orderQuery.lte('created_at', new Date(`${to}T23:59:59.999`).toISOString());
    }

    const [finRes, ordRes] = await Promise.all([finQuery, orderQuery]);
    const allEntries = (unwrap(finRes) || []).map((e) => ({
      ...e,
      id: Number(e.id),
      amount: Number(e.amount),
      is_auto: Boolean(e.is_auto),
    }));
    const allOrders = unwrap(ordRes) || [];

    const paidOrders = allOrders
      .filter((o) => o.payment_status === 'lunas')
      .map((o) => ({
        ...o,
        total_hpp: Number(o.total_hpp || 0),
        items: o.order_items || [],
      }));
    const pendingOrdersCount = allOrders.filter(
      (o) => o.payment_status === 'belum_bayar'
    ).length;

    const aggregated = aggregateFinanceReport({
      entries: allEntries,
      paidOrders,
      pendingOrdersCount,
      totalOrdersCount: allOrders.length,
    });

    const filteredEntries =
      type === 'pemasukan' || type === 'pengeluaran'
        ? allEntries.filter((e) => e.type === type)
        : allEntries;

    return {
      ...aggregated,
      entries: filteredEntries.slice(0, 300),
    };
  }

  return {
    driver: 'supabase',
    checkSchemaReady,
    getAllSettings,
    updateSettings,
    listMenus,
    getMenuById,
    createMenu,
    updateMenu,
    deleteMenu,
    getOrderById,
    getOrderByCode,
    listOrders,
    createOrder,
    updateOrder,
    createFinanceEntry,
    deleteFinanceEntry,
    getFinanceReport,
  };
}
