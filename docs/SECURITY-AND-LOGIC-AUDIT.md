# Audit Keamanan & Integritas — Kasirq Post

Tanggal pemeriksaan: 17 Desember 2026
Branch: `audit/logic-security-baseline`

## Pemeriksaan data sebelum perubahan
- `public.tw_products` berisi **242 baris** dan **242 SKU unik** pada pemeriksaan read-only.
- `tw_sales_history`, `tw_customers`, `tw_suppliers`, `tw_debts`, dan `tw_finances` masing-masing terdeteksi 0 baris pada pemeriksaan saat ini.
- Tidak ada SQL DDL/DML yang dijalankan terhadap database production dalam tahap ini.

## Temuan awal terverifikasi
1. RLS nonaktif pada enam tabel public: `tw_products`, `tw_sales_history`, `tw_customers`, `tw_suppliers`, `tw_debts`, dan `tw_finances`.
2. Prisma schema lama tidak cocok dengan tabel PostgreSQL aktual; sebagian API memanggil tabel/model yang tidak ada.
3. API penjualan lama menyimpan transaksi, utang, dan pengurangan stok sebagai operasi terpisah.
4. API pembelian lama hanya menaikkan stok tanpa riwayat pembelian/ledger yang konsisten.
5. Endpoint reset lama destruktif dan tidak memiliki autentikasi.
6. File environment lokal pernah masuk repository publik.

## Implementasi di branch audit
- Prisma memetakan model `Product`, `Sale`, `Customer`, `Supplier`, `Debt`, dan `Finance` langsung ke tabel `tw_*` yang sudah ada, termasuk pemetaan nama kolom lowercase/camel-case.
- Migration baseline menggunakan `CREATE TABLE IF NOT EXISTS`; migration tambahan hanya menambah kolom `phone` untuk supplier dan membuat tabel baru kategori, stock movements, pembelian, serta item pembelian.
- Kategori awal di-seed dari nilai kategori produk yang sudah ada tanpa mengubah baris produk.
- Halaman barang, SKU, kasir, pelanggan, supplier, penjualan, piutang, keuangan, dan dashboard dialihkan ke API server; akses Supabase JS langsung dari browser di halaman-halaman tersebut dihapus.
- Pembuatan produk mencatat stok awal. Penyesuaian stok, penjualan, pembelian, pembatalan pembelian/penjualan, dan pembayaran piutang menggunakan transaksi database serta row lock untuk mencegah race condition pada stok/piutang dan pembatalan ganda.
- Pembatalan transaksi mengembalikan stok dan membuat catatan pembalik pada buku keuangan. Finance dan stock ledger kini menyimpan `sourceType`/`sourceId` agar audit dan reset tidak bergantung pada pencarian teks deskripsi.
- Hapus produk menjadi arsip; SKU dan histori tetap ada.
- Reset dipisah per modul (input, piutang, penjualan, pembelian, keuangan, operasional menyeluruh) dan tetap terkunci. Ditambahkan ekspor backup logis JSON dengan checksum SHA-256; ini bukan pengganti backup fisik/PITR Supabase.
- CSV export disesuaikan dengan model data aktual dan melindungi dari formula injection spreadsheet. Laporan penjualan/keuangan mengecualikan transaksi batal, menghitung sisa piutang dan pembayaran parsial, serta membedakan nilai persediaan saat ini dari HPP.
- Login pemilik Supabase Auth ditambahkan melalui HttpOnly cookies, pemeriksaan email pemilik, refresh sesi, CSRF Origin check, dan logout. API dan halaman dilindungi middleware; tanpa konfigurasi pemilik aplikasi fail-closed.
- GitHub Actions CI ditambahkan untuk Prisma validate/generate, TypeScript, ESLint modul server/API, dan Next.js build.

## Prinsip arsitektur
- Supabase PostgreSQL adalah satu-satunya sumber data utama.
- Prisma adalah ORM tunggal untuk operasi database dari server Next.js.
- Browser mengakses data melalui API server, bukan query Supabase langsung.
- Operasi stok, penjualan, pembelian, piutang, dan keuangan harus atomik serta dapat diaudit.
- Tidak ada operasi DROP/TRUNCATE atau penggantian SKU.

## Batasan dan pekerjaan yang belum selesai
- Migration belum dijalankan ke Supabase production.
- RLS masih nonaktif pada enam tabel lama. Autentikasi pemilik sudah ditambahkan di kode, tetapi RLS belum diterapkan. SQL remediation disediakan di `docs/AUTH-AND-SECURITY-SETUP.md`; jangan mengaktifkannya sebelum konfigurasi deployment dan uji akses selesai.
- Login membutuhkan `KASIRQ_OWNER_EMAIL`, Supabase Auth owner account, URL/key Supabase, dan `DATABASE_URL` di environment hosting. Environment Vercel belum tersedia di workflow ini, jadi login belum dapat diuji live.
- Hasil GitHub Actions terbaru harus lulus sebelum merge; run sebelumnya sempat menemukan satu TypeScript error pada login page yang sudah diperbaiki, dan run terbaru sedang diperiksa.
- Belum ada uji integrasi transaksi nyata; migration belum diterapkan dan tidak ada operasi reset, DDL/DML production, atau deployment yang dilakukan. Pengujian harus dilakukan di lingkungan terpisah sebelum production.
