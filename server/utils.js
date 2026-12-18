export function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function slugify(text) {
  return (
    String(text || 'menu')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'menu'
  );
}

export function formatMenuRow(row) {
  if (!row) return null;
  let variants = [];
  try {
    const parsed = JSON.parse(row.variants_json || '[]');
    if (Array.isArray(parsed)) variants = parsed.map(String).filter(Boolean);
  } catch {
    variants = [];
  }
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    category: row.category,
    description: row.description || '',
    price: Number(row.price),
    cost_price: Number(row.cost_price || 0),
    price_note: row.price_note || '',
    image_url: row.image_url || '',
    variants,
    is_best_seller: Boolean(row.is_best_seller),
    is_available: Boolean(row.is_available),
    stock: row.stock === null || row.stock === undefined ? null : Number(row.stock),
    sort_order: Number(row.sort_order || 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function hydrateOrder(orderRow, itemsArg) {
  if (!orderRow) return null;
  const rawItems = itemsArg || orderRow.order_items || orderRow.items || [];
  const { order_items: _discard, ...rest } = orderRow;
  const items = [...rawItems]
    .sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
    .map((it) => ({
      ...it,
      id: Number(it.id),
      order_id: Number(it.order_id),
      menu_id: it.menu_id === null || it.menu_id === undefined ? null : Number(it.menu_id),
      unit_price: Number(it.unit_price),
      unit_hpp: Number(it.unit_hpp || 0),
      qty: Number(it.qty),
      line_total: Number(it.line_total),
      line_hpp: Number(it.line_hpp || 0),
    }));

  return {
    ...rest,
    id: Number(rest.id),
    subtotal: Number(rest.subtotal),
    discount: Number(rest.discount || 0),
    delivery_fee: Number(rest.delivery_fee || 0),
    total: Number(rest.total),
    total_hpp: Number(rest.total_hpp || 0),
    cash_received: Number(rest.cash_received || 0),
    change_amount: Number(rest.change_amount || 0),
    items,
  };
}

export function aggregateFinanceReport({ entries, paidOrders, pendingOrdersCount, totalOrdersCount }) {
  let totalPemasukan = 0;
  let totalPengeluaran = 0;
  let totalOperasional = 0;
  let totalHppTercatat = 0;

  const dailyMap = new Map();
  const expenseCatMap = new Map();

  for (const e of entries) {
    const amt = Number(e.amount);
    const dateKey = String(e.entry_date || '').slice(0, 10);
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, { date: dateKey, pemasukan: 0, pengeluaran: 0 });
    }
    const day = dailyMap.get(dateKey);

    if (e.type === 'pemasukan') {
      totalPemasukan += amt;
      day.pemasukan += amt;
    } else {
      totalPengeluaran += amt;
      day.pengeluaran += amt;
      if (e.is_auto && e.category === 'Modal / HPP') {
        totalHppTercatat += amt;
      } else {
        totalOperasional += amt;
      }
      expenseCatMap.set(e.category, (expenseCatMap.get(e.category) || 0) + amt);
    }
  }

  let estimasiHppPenjualan = 0;
  const menuAgg = new Map();
  for (const order of paidOrders) {
    estimasiHppPenjualan += Number(order.total_hpp || 0);
    for (const it of order.items || []) {
      const prev = menuAgg.get(it.menu_name) || {
        menu_name: it.menu_name,
        total_qty: 0,
        total_omzet: 0,
      };
      prev.total_qty += Number(it.qty);
      prev.total_omzet += Number(it.line_total);
      menuAgg.set(it.menu_name, prev);
    }
  }

  const daily_series = [...dailyMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-31);

  const expense_by_category = [...expenseCatMap.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);

  const top_menus = [...menuAgg.values()]
    .sort((a, b) => b.total_qty - a.total_qty)
    .slice(0, 8);

  return {
    summary: {
      total_pemasukan: totalPemasukan,
      total_pengeluaran: totalPengeluaran,
      total_pengeluaran_operasional: totalOperasional,
      total_hpp_tercatat: totalHppTercatat,
      estimasi_hpp_penjualan: estimasiHppPenjualan,
      laba_bersih: totalPemasukan - totalPengeluaran,
      arus_kas_operasional: totalPemasukan - totalOperasional,
      orders_count: totalOrdersCount,
      paid_orders_count: paidOrders.length,
      pending_orders_count: pendingOrdersCount,
    },
    daily_series,
    expense_by_category,
    top_menus,
    entries,
  };
}
