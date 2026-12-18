# dapyur.salma — Order Online, Kasir POS, Keuangan & PWA (Supabase)

Aplikasi web & PWA (bisa di-install seperti app di HP Android/iPhone) untuk bisnis kuliner **`dapyur.salma` (`@dapyursalma`)**, terhubung ke database **Supabase PostgreSQL**.

## 1. Setup Tabel Supabase (Sekali Saja)
1. Buka **SQL Editor** di project Supabase Anda.
2. Copy seluruh isi file [supabase/schema.sql](supabase/schema.sql), paste ke SQL Editor, lalu klik **Run**.
3. Tabel `settings`, `menus`, `orders`, `order_items`, dan `finance_entries` (beserta 4 menu awal `@dapyursalma`) otomatis terbuat dengan Row Level Security aktif.

## 2. Jalankan Secara Lokal
File `.env` menyimpan `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` (jangan pernah commit `.env` ke GitHub!).
```bash
npm install
npm run build
npm start
```
Lalu buka:
- Halaman Customer Order: `http://localhost:3000/`
- Portal Admin & Kasir: `http://localhost:3000/admin` (password awal dapat diubah di tab **Kelola**).

## 3. Deploy Online Gratis di Vercel (Untuk Link Bio Instagram)
Project ini sudah dilengkapi [api/index.js](api/index.js) dan [vercel.json](vercel.json):
1. Upload folder `dapyur-salma` ke GitHub (file `.env` otomatis diabaikan oleh `.gitignore`) atau deploy lewat Vercel CLI.
2. Di pengaturan **Environment Variables** proyek Vercel, tambahkan:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
3. Deploy — link Vercel Anda langsung aktif 24 jam untuk ditaruh di bio Instagram `@dapyursalma`, sementara HP kasir bisa langsung install PWA dari link yang sama!
