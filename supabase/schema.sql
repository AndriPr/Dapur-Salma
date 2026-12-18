-- Schema Database Supabase (PostgreSQL) untuk dapyur.salma (@dapyursalma)
-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor -> New query -> Run

CREATE TABLE IF NOT EXISTS public.settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.menus (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL DEFAULT 'Camilan',
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  cost_price INTEGER NOT NULL DEFAULT 0,
  price_note TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  variants_json TEXT NOT NULL DEFAULT '[]',
  is_best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  stock INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_code TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('customer', 'kasir')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  fulfillment_type TEXT NOT NULL DEFAULT 'ambil',
  delivery_address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  payment_status TEXT NOT NULL DEFAULT 'belum_bayar' CHECK (payment_status IN ('belum_bayar', 'lunas')),
  order_status TEXT NOT NULL DEFAULT 'baru' CHECK (order_status IN ('baru', 'diproses', 'siap', 'selesai', 'dibatalkan')),
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  total_hpp INTEGER NOT NULL DEFAULT 0,
  cash_received INTEGER NOT NULL DEFAULT 0,
  change_amount INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_id BIGINT REFERENCES public.menus(id) ON DELETE SET NULL,
  menu_name TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT '',
  unit_price INTEGER NOT NULL DEFAULT 0,
  unit_hpp INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  line_total INTEGER NOT NULL DEFAULT 0,
  line_hpp INTEGER NOT NULL DEFAULT 0,
  item_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.finance_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('pemasukan', 'pengeluaran')),
  category TEXT NOT NULL,
  amount INTEGER NOT NULL,
  description TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  order_id BIGINT REFERENCES public.orders(id) ON DELETE CASCADE,
  is_auto BOOLEAN NOT NULL DEFAULT FALSE,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_code ON public.orders(order_code);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_menu ON public.order_items(menu_id);
CREATE INDEX IF NOT EXISTS idx_finance_date ON public.finance_entries(entry_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_finance_order ON public.finance_entries(order_id);

-- Aktifkan RLS agar key publik tidak bisa mengakses tabel langsung dari browser
-- Backend Node/Vercel menggunakan Secret Key secara aman di sisi server
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_entries ENABLE ROW LEVEL SECURITY;

-- Fungsi atomik untuk update stok menu (hanya dapat dipanggil oleh service_role/server)
CREATE OR REPLACE FUNCTION public.adjust_menu_stock(p_menu_id BIGINT, p_delta INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stock INTEGER;
BEGIN
  SELECT stock INTO v_stock FROM public.menus WHERE id = p_menu_id FOR UPDATE;
  IF NOT FOUND OR v_stock IS NULL THEN
    RETURN NULL;
  END IF;
  IF v_stock + p_delta < 0 THEN
    RAISE EXCEPTION 'Stok menu tidak mencukupi (tersisa %)', v_stock;
  END IF;
  UPDATE public.menus
  SET stock = v_stock + p_delta,
      updated_at = NOW()
  WHERE id = p_menu_id;
  RETURN v_stock + p_delta;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_menu_stock(BIGINT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_menu_stock(BIGINT, INTEGER) TO service_role;

-- Pengaturan awal toko dapyur.salma
INSERT INTO public.settings (key, value) VALUES
  ('store_name', 'dapyur.salma'),
  ('store_handle', '@dapyursalma'),
  ('tagline', 'Pasangan Sempurna untuk Camilan Anda'),
  ('whatsapp', '083191379568'),
  ('staff_pin', '9568'),
  ('is_open', '1'),
  ('auto_record_hpp', '1'),
  ('qris_note', 'Scan QRIS DAPYURSALMA di bawah ini, lalu kirim bukti pembayaran via WhatsApp 083191379568.'),
  ('qris_image_url', '/images/qris-dapyursalma.jpg'),
  ('bank_info', 'Transfer / E-Wallet: Hubungi WhatsApp 083191379568 (dapat diubah di Pengaturan)'),
  ('store_address', 'Dapyur Salma Homemade Kitchen')
ON CONFLICT (key) DO NOTHING;

-- 4 Menu awal dari Instagram @dapyursalma
INSERT INTO public.menus (
  name, slug, category, description, price, cost_price,
  price_note, image_url, variants_json, is_best_seller, is_available, stock, sort_order
) VALUES
  (
    'Cireng Ayam Suwir Kemangi Pedas (Syireng)',
    'cireng-ayam-suwir-kemangi',
    'Cireng & Gurih',
    'Best seller terjual 1.500+ pcs! Cireng renyah isi ayam suwir pedas wangi kemangi. Tersedia matang siap santap atau mentah isi 9 pcs/box.',
    15000,
    8000,
    'Harga sementara — sesuaikan di menu Kelola',
    '/images/menu-cireng.jpg',
    '["Matang - Pedas Sedang","Matang - Extra Pedas","Mentah / Frozen (Isi 9 pcs)"]',
    TRUE,
    TRUE,
    NULL,
    1
  ),
  (
    'Pisang Kembung Glaze (Pismbung)',
    'pisang-kembung-glaze',
    'Pisang & Manis',
    'Pisang goreng renyah berbentuk bulat gigit dengan balutan glaze lumer melimpah. Bisa pilih 1 rasa atau mix 2 rasa dalam box.',
    12000,
    6000,
    'Harga sementara — sesuaikan di menu Kelola',
    '/images/menu-pismbung.jpg',
    '["Coklat","Matcha","Tiramisu","Cookies & Cream","Mix Coklat + Matcha"]',
    TRUE,
    TRUE,
    NULL,
    2
  ),
  (
    'Kimbab Seribuan',
    'kimbab-seribuan',
    'Kimbab & Snack',
    'Nasi gulung nori isi sosis dan sayuran berbumbu lengkap dengan saus sambal & mayones. Cocok untuk camilan harian maupun Jumat Berkah.',
    1000,
    550,
    'Sesuai IG: seribuan (Rp 1.000/pc)',
    '/images/menu-kimbab.jpg',
    '["Original (Mayones + Saus)","Tanpa Pedas (Mayones Saja)"]',
    FALSE,
    TRUE,
    NULL,
    3
  ),
  (
    'Bolu Pisang Coklat',
    'bolu-pisang-coklat',
    'Kue & Bolu',
    'Bolu pisang coklat homemade lembut dengan topping irisan pisang karamel dan potongan coklat manis.',
    35000,
    18000,
    'Harga sementara — sesuaikan di menu Kelola',
    '/images/menu-bolu.jpg',
    '["1 Loyang Utuh","Setengah Loyang"]',
    FALSE,
    TRUE,
    NULL,
    4
  )
ON CONFLICT (slug) DO NOTHING;
