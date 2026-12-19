# Kebijakan Reset KasirQ

## Prinsip perlindungan
- Reset tidak pernah menghapus atau mengganti SKU, nama produk, kategori produk, harga, maupun identitas master produk.
- Setiap reset adalah tindakan terpisah dengan ruang lingkup eksplisit; tidak ada tombol reset gabungan yang diam-diam menghapus semua modul.
- Reset operasional menyeluruh adalah tingkat tertinggi untuk mengosongkan data operasional dan memulai ulang aplikasi, bukan menghapus master katalog.
- Endpoint reset tetap berada di balik sesi owner aplikasi. Selain sesi tersebut, reset meminta ID owner diketik ulang dan password owner (maksimal 4 karakter) sebagai konfirmasi tambahan. Reset hanya boleh berjalan setelah backup yang dapat diverifikasi, pratinjau jumlah data, konfirmasi eksplisit, dan catatan audit tersedia.

## Tingkat reset
1. **Reset data input**: membersihkan data operasional yang dipilih, bukan master SKU/produk. Nilai stok tidak boleh diubah diam-diam; reset stok harus menjadi langkah terpisah dengan preview dan audit.
2. **Reset piutang**: hanya catatan piutang dan pembayaran yang benar-benar terhubung ke piutang tersebut. Tidak boleh menghapus penjualan asal. Catatan lama dengan finance source kosong harus direkonsiliasi manual; catatan baru menggunakan sourceType/sourceId.
3. **Reset penjualan**: hanya penjualan terpilih/seluruh penjualan sesuai scope, dengan rekonsiliasi stok, piutang, dan kas secara atomik. Jangan menghapus baris finance/debt hanya berdasarkan teks deskripsi.
4. **Reset pembelian**: pembelian dan item pembelian terkait, beserta mutasi stok dan finance yang memiliki referensi pembelian eksplisit.
5. **Reset keuangan**: catatan keuangan yang dipilih; tidak boleh mengubah SKU, pelanggan, supplier, atau stok. Entri yang berasal dari transaksi harus dibatalkan melalui transaksi sumber, bukan dihapus secara terpisah.
6. **Reset operasional menyeluruh**: mengosongkan seluruh transaksi operasional, piutang, pembelian, penjualan, pembayaran, dan ledger terkait secara atomik. Master SKU/produk, kategori, supplier, pelanggan, dan pengaturan toko dipertahankan kecuali pemilik memilih reset master terpisah melalui prosedur khusus.

## Pengaman implementasi
- Endpoint reset tetap nonaktif sampai backup yang dapat dipulihkan diverifikasi, scope Reset Data Input dipastikan, relasi transaksi lama direkonsiliasi, dan audit log reset tersedia. Sesi owner aplikasi dan konfirmasi ulang ID/password owner sama-sama diwajibkan.
- UI menampilkan pilihan reset per modul secara terpisah dan menjelaskan cakupan; kontrol saat ini dikunci, bukan tombol palsu yang mengaku berhasil.
- Reset menyeluruh memerlukan backup, verifikasi backup, preview tabel/baris terdampak, konfirmasi ulang, serta audit log.
- Finance dan stock ledger baru menyimpan sourceType/sourceId untuk relasi berdasarkan ID. Catatan legacy yang belum memiliki referensi tidak boleh dihapus otomatis berdasarkan teks deskripsi.
- Setelah reset, lakukan pemeriksaan integritas: SKU unik/tidak kosong, stok tidak negatif, saldo piutang, dan rekonsiliasi kas.
- Tidak menjalankan reset atau migrasi destruktif pada database produksi selama pengaman di atas belum lulus verifikasi.


## Backup sementara
Endpoint `GET /api/system/backup` menghasilkan ekspor logis JSON untuk seluruh tabel operasional dan master yang dipetakan Prisma, termasuk SHA-256 pada header `X-Backup-SHA256`. Endpoint ini mengikuti mode akses aplikasi; reset sendiri tidak mensyaratkan sesi login pemilik.

Ekspor JSON membantu pemulihan data, tetapi **bukan pengganti backup fisik/PITR Supabase**: ekspor ini tidak mencakup konfigurasi proyek, pengguna Auth, secret, bucket Storage, atau seluruh objek database di luar model KasirQ. Karena itu tombol reset tetap terkunci sampai backup Supabase yang dapat dipulihkan dan prosedur restore diuji.
