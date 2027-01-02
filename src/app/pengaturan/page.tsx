"use client";

import { useState, useEffect } from "react";
import * as XLSX from "xlsx";

export interface FeatureSettings {
  barang: boolean;
  kodeBarang: boolean;
  pelanggan: boolean;
  supplier: boolean;
  pembelian: boolean; // Mengontrol visibilitas menu Hutang & Piutang
  penjualan: boolean;
  keuangan: boolean;
}



export default function PengaturanPage() {
  const DEFAULT_FEATURES: FeatureSettings = {
    barang: true,
    kodeBarang: true,
    pelanggan: true,
    supplier: true,
    pembelian: true,
    penjualan: true,
    keuangan: true,
  };
  const [storeName, setStoreName] = useState("KASIRQ STORE");
  const [appName, setAppName] = useState("KasirQ Retail Management");
  const [appTagline, setAppTagline] = useState("SMART RETAIL MANAGEMENT");
  const [storeAddress, setStoreAddress] = useState("Jl. Gatot Subroto No. 88, Solo");
  const [storePhone, setStorePhone] = useState("081234567890");
  const [thermalSize, setThermalSize] = useState("80 mm (Standar POS)");
  const [headerReceipt, setHeaderReceipt] = useState("Selamat Datang di KASIRQ STORE");
  const [footerReceipt, setFooterReceipt] = useState("Terima Kasih Atas Kunjungan Anda!");
  const [ppnActive, setPpnActive] = useState(true);
  const [ppnValue, setPpnValue] = useState(11);
  const [pphActive, setPphActive] = useState(false);
  const loadingReset = false;
  const [databaseBackupProof, setDatabaseBackupProof] = useState<{ createdAt: string; checksum: string; proof: string } | null>(null);
  const [excelBackupProof, setExcelBackupProof] = useState<{ createdAt: string; checksum: string; proof: string } | null>(null);
  const [resetOwnerId, setResetOwnerId] = useState("");
  const [resetOwnerPassword, setResetOwnerPassword] = useState("");
  const [resettingScopedData, setResettingScopedData] = useState(false);
  const resetButtonDisabled = !databaseBackupProof || !excelBackupProof || resettingScopedData || !resetOwnerId.trim() || !resetOwnerPassword;

  // State Pengaturan Toggle Fitur
  const [features, setFeatures] = useState<FeatureSettings>(DEFAULT_FEATURES);

  const [isOnline, setIsOnline] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const savedStore = localStorage.getItem("tw_store_name");
    if (savedStore) setStoreName(savedStore);

    const savedApp = localStorage.getItem("tw_app_name");
    if (savedApp) setAppName(savedApp);
    const savedTagline = localStorage.getItem("tw_app_tagline");
    if (savedTagline !== null && savedTagline.trim() !== "" && savedTagline !== "SISTEM KASIR PINTAR") setAppTagline(savedTagline);
    else setAppTagline("SMART RETAIL MANAGEMENT");

    const savedAddress = localStorage.getItem("tw_store_address");
    if (savedAddress) setStoreAddress(savedAddress);

    const savedPhone = localStorage.getItem("tw_store_phone");
    if (savedPhone) setStorePhone(savedPhone);
    const savedThermalSize = localStorage.getItem("tw_thermal_size");
    if (savedThermalSize === "58 mm (Mini Thermal)" || savedThermalSize === "80 mm (Standar POS)") setThermalSize(savedThermalSize);
    const savedHeader = localStorage.getItem("tw_receipt_header");
    if (savedHeader !== null) setHeaderReceipt(savedHeader);
    const savedFooter = localStorage.getItem("tw_receipt_footer");
    if (savedFooter !== null) setFooterReceipt(savedFooter);
    const savedPpnActive = localStorage.getItem("tw_ppn_active");
    if (savedPpnActive !== null) setPpnActive(savedPpnActive === "true");
    const savedPpnValue = localStorage.getItem("tw_ppn_value");
    if (savedPpnValue !== null && Number.isFinite(Number(savedPpnValue)) && Number(savedPpnValue) >= 0 && Number(savedPpnValue) <= 100) setPpnValue(Number(savedPpnValue));
    const savedPphActive = localStorage.getItem("tw_pph_active");
    if (savedPphActive !== null) setPphActive(savedPphActive === "true");

    // Normalize saved feature settings so missing/invalid keys cannot break module toggles.
    const savedFeatures = localStorage.getItem("kasirq_features");
    if (savedFeatures) {
      try {
        const parsed = JSON.parse(savedFeatures);
        setFeatures(parsed && typeof parsed === "object" ? { ...DEFAULT_FEATURES, ...parsed } : DEFAULT_FEATURES);
      } catch {
        setFeatures(DEFAULT_FEATURES);
      }
    }

    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!storeName.trim() || !appName.trim() || !appTagline.trim()) {
        setMessage("Nama aplikasi, nama toko, dan tagline wajib diisi.");
        return;
      }
      if (!Number.isFinite(ppnValue) || ppnValue < 0 || ppnValue > 100) {
        setMessage("Nilai PPN harus berada di antara 0 sampai 100 persen.");
        return;
      }
      localStorage.setItem("tw_store_name", storeName.trim());
      localStorage.setItem("tw_app_name", appName.trim());
      localStorage.setItem("tw_app_tagline", appTagline.trim());
      localStorage.setItem("tw_store_address", storeAddress.trim());
      localStorage.setItem("tw_store_phone", storePhone.trim());
      localStorage.setItem("tw_thermal_size", thermalSize);
      localStorage.setItem("tw_receipt_header", headerReceipt.trim());
      localStorage.setItem("tw_receipt_footer", footerReceipt.trim());
      localStorage.setItem("tw_ppn_active", String(ppnActive));
      localStorage.setItem("tw_ppn_value", String(ppnValue));
      localStorage.setItem("tw_pph_active", String(pphActive));
      window.dispatchEvent(new Event("storage"));
      setMessage("Pengaturan toko, struk, dan pajak berhasil disimpan.");
    } catch {
      setMessage("Pengaturan gagal disimpan di perangkat ini. Periksa ruang penyimpanan browser.");
    }
  };

  const handleToggleFeature = (key: keyof FeatureSettings) => {
    const featureName = key === "pembelian" ? "Hutang & Piutang" : key;
    const isCurrentlyEnabled = features[key];
    if (isCurrentlyEnabled) {
      const firstApproval = window.confirm(
        `Persetujuan 1 dari 2\\n\\nAnda akan menonaktifkan fitur "${featureName}". Lanjutkan ke konfirmasi akhir?`
      );
      if (!firstApproval) return;
      const secondApproval = window.confirm(
        `Persetujuan 2 dari 2\\n\\nNonaktifkan "${featureName}" sekarang? Menu fitur akan disembunyikan dari navigasi.`
      );
      if (!secondApproval) return;
    }
    const updated = { ...features, [key]: !isCurrentlyEnabled };
    try {
      localStorage.setItem("kasirq_features", JSON.stringify(updated));
      setFeatures(updated);
      window.dispatchEvent(new Event("storage"));
      setMessage(isCurrentlyEnabled
        ? `Fitur "${featureName}" berhasil dinonaktifkan setelah dua persetujuan.`
        : `Fitur "${featureName}" berhasil diaktifkan.`);
    } catch {
      setMessage("Perubahan fitur gagal disimpan. Periksa penyimpanan browser.");
    }
    setTimeout(() => setMessage(""), 5000);
  };

  const handleDownloadDatabaseBackup = async () => {
    try {
      const response = await fetch("/api/system/backup", { cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Backup database gagal dibuat.");
      }
      const proof = response.headers.get("X-Backup-Proof");
      const createdAt = response.headers.get("X-Backup-Created-At");
      const checksum = response.headers.get("X-Backup-SHA256");
      if (!proof || !createdAt || !checksum) throw new Error("Backup berhasil diunduh tetapi bukti validasi tidak tersedia. Reset tetap terkunci.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kasirq-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setDatabaseBackupProof({ createdAt, checksum, proof });
      setMessage("Backup Database berhasil dibuat dan bukti validasinya tersimpan.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Backup database gagal.");
    }
  };

  // Export always reads the current database backup; localStorage is not an authoritative source.
  const handleExportExcel = async () => {
    try {
      const response = await fetch("/api/system/backup", { cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Data database gagal dimuat untuk export.");
      }
      const backupProofHeader = response.headers.get("X-Backup-Proof");
      const backupCreatedAt = response.headers.get("X-Backup-Created-At");
      const backupChecksum = response.headers.get("X-Backup-SHA256");
      if (!backupProofHeader || !backupCreatedAt || !backupChecksum) throw new Error("Bukti validasi backup tidak tersedia. Export Excel dibatalkan.");
      const backup = await response.json();
      if (backup?.format !== "kasirq-database-backup" || !backup?.data) {
        throw new Error("Format backup database tidak dikenali. Export dibatalkan.");
      }

      const data = backup.data;
      const products = Array.isArray(data.products) ? data.products : [];
      if (Number(backup.recordCounts?.products) !== products.length) throw new Error("Jumlah SKU dalam backup Excel tidak konsisten. Export dibatalkan.");
      const sales = Array.isArray(data.sales) ? data.sales : [];
      const finances = Array.isArray(data.finances) ? data.finances : [];
      const customers = Array.isArray(data.customers) ? data.customers : [];
      const suppliers = Array.isArray(data.suppliers) ? data.suppliers : [];
      const categories = Array.isArray(data.categories) ? data.categories : [];
      const stockMovements = Array.isArray(data.stockMovements) ? data.stockMovements : [];
      const purchases = Array.isArray(data.purchases) ? data.purchases : [];
      const purchaseItems = Array.isArray(data.purchaseItems) ? data.purchaseItems : [];
      const debts = Array.isArray(data.debts) ? data.debts : [];
      const supplierProducts = Array.isArray(data.supplierProducts) ? data.supplierProducts : [];
      const activeProducts = products.filter((product: any) => product.isactive !== false && String(product.status ?? "").toLowerCase() !== "archived");

      const workbook = XLSX.utils.book_new();
      const addSheet = (name: string, rows: any[][]) => XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
      const addRawBackupSheet = (name: string, rows: any[]) => {
        const headers = rows.length ? Object.keys(rows[0]) : ["(kosong)"];
        addSheet(name, [headers, ...rows.map((row: any) => headers.map((key) => {
          const value = row[key];
          return value !== null && typeof value === "object" ? JSON.stringify(value) : value ?? "";
        }))]);
      };
      addRawBackupSheet("Backup_Produk", products);
      addRawBackupSheet("Backup_Penjualan", sales);
      addRawBackupSheet("Backup_Pelanggan", customers);
      addRawBackupSheet("Backup_Supplier", suppliers);
      addRawBackupSheet("Backup_Keuangan", finances);
      addRawBackupSheet("Backup_Kategori", categories);
      addRawBackupSheet("Backup_MutasiStok", stockMovements);
      addRawBackupSheet("Backup_Pembelian", purchases);
      addRawBackupSheet("Backup_ItemPembelian", purchaseItems);
      addRawBackupSheet("Backup_Piutang", debts);
      addRawBackupSheet("Backup_RelasiSupplierSKU", supplierProducts);
      const lastRow = "1048576";

      addSheet("Ringkasan_Dashboard", [
        ["LAPORAN RINGKASAN EKSEKUTIF - " + storeName],
        ["Waktu ekspor database:", backup.createdAt],
        ["Sumber data:", "Supabase KasirQ - backup langsung"],
        [],
        ["Keterangan Metrik", "Nilai"],
        ["Total Master SKU", { t: "n", f: `COUNTA(Master_SKU!A3:A${lastRow})` }],
        ["Total Produk Aktif", { t: "n", f: `COUNTA(Inventaris_Stok!A3:A${lastRow})` }],
        ["Omzet Penjualan (tidak termasuk batal)", { t: "n", f: `SUMIFS(Riwayat_Penjualan!E3:E${lastRow},Riwayat_Penjualan!H3:H${lastRow},"<>CANCELLED")` }],
        ["Total Arus Kas Masuk", { t: "n", f: `SUMIF(Arus_Keuangan!C3:C${lastRow},"Masuk",Arus_Keuangan!E3:E${lastRow})` }],
        ["Total Arus Kas Keluar", { t: "n", f: `SUMIF(Arus_Keuangan!C3:C${lastRow},"Keluar",Arus_Keuangan!E3:E${lastRow})` }],
        ["Total Nilai Stok (Harga Beli × Stok)", { t: "n", f: `SUM(Inventaris_Stok!F3:F${lastRow})` }],
      ]);

      addSheet("Master_SKU", [
        ["MASTER SKU"],
        ["SKU", "Nama Barang", "Kategori", "Harga Beli", "Harga Retail", "Harga Grosir", "Satuan", "Status", "Aktif"],
        ...products.map((p: any) => [p.skuCode, p.name, p.category, p.buyPrice, p.retailPrice, p.wholesalePrice, p.unit, p.status, p.isactive !== false ? "Ya" : "Tidak"]),
      ]);

      addSheet("Inventaris_Stok", [
        ["INVENTARIS STOK AKTIF"],
        ["SKU", "Nama Barang", "Kategori", "Stok", "Harga Beli", "Nilai Stok"],
        ...activeProducts.map((p: any, index: number) => [p.skuCode, p.name, p.category, Number(p.stock ?? 0), Number(p.buyPrice ?? 0), { t: "n", f: `D${index + 3}*E${index + 3}` }]),
      ]);

      addSheet("Riwayat_Penjualan", [
        ["RIWAYAT PENJUALAN"],
        ["ID Transaksi", "Tanggal", "Pelanggan", "Metode Pembayaran", "Total", "Dibayar Awal", "Kembalian", "Status"],
        ...sales.map((s: any) => [s.id, s.date, s.customername, s.paymentmethod, Number(s.total ?? 0), Number(s.pay ?? 0), Number(s.change ?? 0), s.status]),
      ]);

      addSheet("Detail_Item_Penjualan", [
        ["DETAIL ITEM PENJUALAN"],
        ["ID Transaksi", "SKU", "Nama Barang", "Qty", "Harga Jual", "Harga Modal Snapshot", "Subtotal"],
        ...sales.flatMap((s: any) => (Array.isArray(s.items) ? s.items : []).map((item: any) => [
          s.id, item.skuCode ?? item.productId ?? item.id, item.name, Number(item.qty ?? item.quantity ?? 0),
          Number(item.sellPrice ?? item.price ?? 0), Number(item.buyPrice ?? 0), Number(item.subtotal ?? 0),
        ])),
      ]);

      addSheet("Arus_Keuangan", [
        ["BUKU BESAR ARUS KEUANGAN"],
        ["ID", "Tanggal", "Jenis", "Kategori", "Nominal", "Keterangan", "Sumber Modul", "ID Sumber"],
        ...finances.map((f: any) => [f.id, f.date, f.type, f.category, Number(f.amount ?? 0), f.description, f.source_type, f.source_id]),
      ]);

      addSheet("Pembelian", [
        ["RIWAYAT PEMBELIAN"],
        ["ID Pembelian", "Nomor Invoice", "Supplier ID", "Subtotal Item", "Total", "Status", "Tanggal"],
        ...purchases.map((p: any) => [p.id, p.invoice_number, p.supplier_id, Number(p.subtotal ?? 0), Number(p.total ?? 0), p.status, p.created_at]),
      ]);

      addSheet("Detail_Pembelian", [
        ["DETAIL ITEM PEMBELIAN"],
        ["ID Item", "ID Pembelian", "SKU", "Qty", "Harga Modal", "Subtotal"],
        ...purchaseItems.map((item: any) => [item.id, item.purchase_id, item.product_id, Number(item.quantity ?? 0), Number(item.unit_cost ?? 0), Number(item.subtotal ?? 0)]),
      ]);

      addSheet("Mutasi_Stok", [
        ["RIWAYAT MUTASI STOK"],
        ["ID Mutasi", "SKU", "Jenis", "Jumlah (+/-)", "Sumber", "ID Sumber", "Catatan", "Tanggal"],
        ...stockMovements.map((m: any) => [m.id, m.product_id, m.type, Number(m.quantity ?? 0), m.source_type, m.source_id, m.note, m.created_at]),
      ]);

      addSheet("Piutang", [
        ["DATA PIUTANG (dipertahankan saat reset terbatas)"],
        ["ID", "ID Transaksi", "Nama Pelanggan", "Nominal", "Dibayar", "Sisa", "Tanggal", "Status", "Dibuat"],
        ...debts.map((d: any) => [d.id, d.trxid, d.customername, Number(d.amount ?? 0), Number(d.paidamount ?? 0), Number(d.remainingamount ?? 0), d.date, d.status, d.created_at]),
      ]);

      addSheet("Relasi_Supplier_SKU", [
        ["HUBUNGAN SUPPLIER DAN SKU"],
        ["ID", "ID Supplier", "SKU", "Dibuat"],
        ...supplierProducts.map((link: any) => [link.id, link.supplier_id, link.product_id, link.created_at]),
      ]);

      addSheet("Pelanggan", [
        ["DATA PELANGGAN"],
        ["ID", "Nama", "Telepon", "Alamat", "Dibuat"],
        ...customers.map((c: any) => [c.id, c.name, c.phone, c.address, c.created_at]),
      ]);

      addSheet("Supplier", [
        ["DATA SUPPLIER"],
        ["ID", "Nama", "Kontak", "Telepon", "Alamat", "Dibuat"],
        ...suppliers.map((s: any) => [s.id, s.name, s.contact, s.phone, s.address, s.created_at]),
      ]);

      addSheet("Kategori", [
        ["DATA KATEGORI"],
        ["ID", "Nama Kategori", "Dibuat", "Diperbarui"],
        ...categories.map((c: any) => [c.id, c.name, c.created_at, c.updated_at]),
      ]);

      XLSX.writeFile(workbook, `Laporan_Database_KasirQ_${Date.now()}.xlsx`);
      setExcelBackupProof({ createdAt: backupCreatedAt, checksum: backupChecksum, proof: backupProofHeader });
      setMessage("Backup Excel berhasil dibuat dan bukti validasinya tersimpan.");
    } catch (error) {
      console.error("KasirQ Excel export failed", error);
      setMessage(error instanceof Error ? error.message : "Gagal melakukan export database ke Excel.");
    }
  };

  const handleDatabaseReset = async (scope: "all_database" | "operational_database") => {
    if (!databaseBackupProof || !excelBackupProof) { setMessage("Backup Database dan Backup Excel wajib diselesaikan keduanya."); return; }
    if (!resetOwnerId.trim() || !resetOwnerPassword) { setMessage("ID Owner dan password wajib diisi."); return; }
    const first = scope === "all_database"
      ? "PERSETUJUAN 1/2 — Reset All Database menghapus seluruh data operasional termasuk SKU, harga, stok, kategori, transaksi, pelanggan, supplier, pembelian, keuangan, dan pengaturan toko. Akun Owner, Role ID, autentikasi, dan logika sistem tetap dipertahankan. Lanjutkan?"
      : "PERSETUJUAN 1/2 — Reset Database Transaksi menghapus penjualan, pelanggan, supplier, pembelian, keuangan, piutang, mutasi stok, relasi supplier-SKU, dan pengaturan toko. Seluruh SKU, harga, stok, kategori, akun Owner, Role ID, autentikasi, dan logika sistem dipertahankan. Lanjutkan?";
    if (!window.confirm(first)) return;
    if (!window.confirm("PERSETUJUAN 2/2 — Kedua backup telah dibuat. Tindakan reset tidak dapat dibatalkan. Jalankan sekarang?")) return;
    setResettingScopedData(true);
    try {
      const response = await fetch("/api/system/reset", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, ownerId: resetOwnerId.trim(), password: resetOwnerPassword, databaseBackup: databaseBackupProof, excelBackup: excelBackupProof }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true || result.result?.scope !== scope) throw new Error(result.error || "Reset gagal. Hasil database belum dapat dipastikan.");
      setDatabaseBackupProof(null); setExcelBackupProof(null); setResetOwnerPassword("");
      ["tw_store_name","tw_app_name","tw_app_tagline","tw_store_address","tw_store_phone","tw_thermal_size","tw_receipt_header","tw_receipt_footer","tw_ppn_active","tw_ppn_value","tw_pph_active"].forEach(key => localStorage.removeItem(key));
      setMessage(result.message || "Reset selesai dan hasilnya terverifikasi.");
      window.dispatchEvent(new Event("storage"));
      window.setTimeout(() => window.location.reload(), 1200);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Reset gagal diproses."); }
    finally { setResettingScopedData(false); }
  };

  const featureList: { key: keyof FeatureSettings; title: string; desc: string }[] = [
    { key: "barang", title: "Modul Barang & Pembelian Supplier", desc: "Master inventaris, barang masuk, dan pencatatan pembayaran supplier" },
    { key: "kodeBarang", title: "Modul Kode Barang (SKU)", desc: "Katalog master data SKU dan penetapan harga" },
    { key: "pelanggan", title: "Modul Pelanggan", desc: "Manajemen database pelanggan & member" },
    { key: "supplier", title: "Modul Supplier", desc: "Database pemasok/supplier toko" },
    { key: "penjualan", title: "Modul Penjualan & Laporan", desc: "Laporan riwayat transaksi penjualan" },
    { key: "keuangan", title: "Modul Keuangan", desc: "Catatan arus kas, pemasukan, dan pengeluaran" },
  ];

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      <style>{`.kasirq-reset-action:not(:disabled):active { transform: translateY(2px) scale(0.99); box-shadow: inset 0 3px 6px rgba(0,0,0,.28); } .kasirq-reset-action:disabled { box-shadow: none; } .kasirq-reset-action:focus-visible { outline: 3px solid #93C5FD; outline-offset: 2px; }`}</style>
      
      <div className="tw-content" style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "20px", padding: "24px" }}>
        
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          
          {/* PANEL FORM PENGATURAN & IDENTITAS TOKO */}
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Pengaturan Aplikasi &amp; Identitas Toko</h3>

            {message && (
              <div style={{ padding: "12px", background: "#D1FAE5", color: "#065F46", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #A7F3D0" }}>
                ✓ {message}
              </div>
            )}

            <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Aplikasi</label>
                  <input
                    type="text"
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Toko / Brand</label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Tagline Sidebar</label>
                <input
                  type="text"
                  value={appTagline}
                  onChange={(e) => setAppTagline(e.target.value)}
                  placeholder="Contoh: SISTEM KASIR PINTAR"
                  maxLength={80}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Alamat Lengkap Toko</label>
                <textarea
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  rows={2}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500", resize: "none" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>No. Telepon Toko</label>
                  <input
                    type="text"
                    value={storePhone}
                    onChange={(e) => setStorePhone(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Ukuran Struk Thermal</label>
                  <select
                    value={thermalSize}
                    onChange={(e) => setThermalSize(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  >
                    <option value="80 mm (Standar POS)">80 mm (Standar POS)</option>
                    <option value="58 mm (Mini Thermal)">58 mm (Mini Thermal)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "6px", fontWeight: "600" }}>Cetak Struk (Header &amp; Footer)</label>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#64748B", display: "block", marginBottom: "2px", fontWeight: "500" }}>Header Struk</span>
                    <input
                      type="text"
                      value={headerReceipt}
                      onChange={(e) => setHeaderReceipt(e.target.value)}
                      style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                    />
                  </div>
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#64748B", display: "block", marginBottom: "2px", fontWeight: "500" }}>Footer Struk</span>
                    <input
                      type="text"
                      value={footerReceipt}
                      onChange={(e) => setFooterReceipt(e.target.value)}
                      style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "6px", fontWeight: "600" }}>Pengaturan Pajak (PPN &amp; PPh)</label>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", background: "#F8FAFC", padding: "12px", borderRadius: "8px", border: "1px solid #E2E8F0" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", cursor: "pointer", color: "#0F172A", fontWeight: "500" }}>
                      <input
                        type="checkbox"
                        checked={ppnActive}
                        onChange={(e) => setPpnActive(e.target.checked)}
                        style={{ width: "16px", height: "16px" }}
                      />
                      Aktifkan Pajak PPN
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <input
                        type="number"
                        value={ppnValue}
                        onChange={(e) => setPpnValue(Number(e.target.value))}
                        style={{ width: "60px", padding: "4px 8px", textAlign: "center", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontWeight: "600" }}
                      />
                      <span style={{ fontSize: "0.85rem", color: "#334155", fontWeight: "600" }}>%</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", cursor: "pointer", color: "#0F172A", fontWeight: "500" }}>
                      <input
                        type="checkbox"
                        checked={pphActive}
                        onChange={(e) => setPphActive(e.target.checked)}
                        style={{ width: "16px", height: "16px" }}
                      />
                      Aktifkan Pajak PPh
                    </label>
                  </div>
                </div>
              </div>

              <button type="submit" className="tw-btn tw-btn-primary" style={{ padding: "12px", fontWeight: "600", marginTop: "8px", background: "#059669", color: "#fff", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "0.9rem" }}>
                Simpan Perubahan Pengaturan
              </button>
            </form>
          </div>

          {/* PANEL KARTU MANAGEMENT TOGGLE MODUL / FITUR */}
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <div>
              <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Pengaturan Fitur &amp; Modul KasirQ</h3>
              <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>
                Aktifkan atau nonaktifkan modul yang tidak digunakan agar tampilan navigasi sidebar lebih ringkas.
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {featureList.map((item) => {
                const isEnabled = features[item.key];
                return (
                  <div
                    key={item.key}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "12px",
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                      borderRadius: "10px",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontWeight: "600", fontSize: "0.85rem", color: isEnabled ? "#0F172A" : "#64748B" }}>
                        {item.title}
                      </span>
                      <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>{item.desc}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFeature(item.key)}
                      style={{
                        padding: "6px 14px",
                        borderRadius: "8px",
                        border: isEnabled ? "1px solid #A7F3D0" : "1px solid #FCA5A5",
                        fontWeight: "600",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                        background: isEnabled ? "#D1FAE5" : "#FEE2E2",
                        color: isEnabled ? "#065F46" : "#991B1B",
                      }}
                    >
                      {isEnabled ? "Aktif" : "Non-Aktif"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* KOLOM KANAN: BACKUP & FULL RESET */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <h3 className="tw-card-title" style={{ fontSize: "1rem", color: "#0F172A", fontWeight: "600", marginBottom: "6px" }}>Backup All Data &amp; Export Excel</h3>
            <p style={{ fontSize: "0.8rem", color: "#64748B", fontWeight: "500", marginBottom: "16px" }}>
              Unduh database toko Anda dalam berkas spreadsheet multi-sheet.
            </p>
            <button
              onClick={handleDownloadDatabaseBackup}
              style={{
                width: "100%",
                background: "#0F172A",
                color: "#ffffff",
                padding: "12px",
                borderRadius: "8px",
                border: "none",
                fontWeight: "600",
                fontSize: "0.85rem",
                cursor: "pointer",
                marginBottom: "10px",
              }}
            >
              Backup Database
            </button>
            <button
              onClick={handleExportExcel}
              style={{
                width: "100%",
                background: "#059669",
                color: "#ffffff",
                padding: "12px",
                borderRadius: "8px",
                border: "none",
                fontWeight: "600",
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                boxShadow: "0 4px 12px rgba(5, 150, 105, 0.2)",
              }}
            >
              <span>📊</span>Backup Excel
            </button>
          </div>

          <div className="tw-card" style={{ border: "1px solid #CBD5E1", background: "#FFFFFF", borderRadius: "12px", padding: "18px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <h3 className="tw-card-title" style={{ fontSize: "1rem", color: "#0F172A", fontWeight: "700", margin: "0 0 6px" }}>Dua Kategori Reset Database</h3>
            <p style={{ fontSize: "0.78rem", color: "#64748B", marginBottom: 12 }}>Kedua backup wajib selesai. Akun Owner, Role ID, autentikasi, dan logika sistem tidak dihapus.</p>
            <div style={{ padding: 10, border: "1px solid #E2E8F0", borderRadius: 8, marginBottom: 12, fontSize: "0.75rem" }}>
              <div>Backup Database: <strong style={{ color: databaseBackupProof ? "#047857" : "#B45309" }}>{databaseBackupProof ? "Terverifikasi" : "Belum selesai"}</strong></div>
              <div>Backup Excel: <strong style={{ color: excelBackupProof ? "#047857" : "#B45309" }}>{excelBackupProof ? "Terverifikasi" : "Belum selesai"}</strong></div>
            </div>
            <label style={{ display: "block", color: "#334155", fontSize: "0.78rem", fontWeight: 600, marginBottom: 5 }}>ID Owner</label>
            <input value={resetOwnerId} onChange={e => setResetOwnerId(e.target.value)} maxLength={32} autoComplete="username" placeholder="Masukkan ID Owner" style={{ width: "100%", padding: 9, border: "1px solid #CBD5E1", borderRadius: 7, marginBottom: 9 }} />
            <label style={{ display: "block", color: "#334155", fontSize: "0.78rem", fontWeight: 600, marginBottom: 5 }}>Password Owner</label>
            <input type="password" value={resetOwnerPassword} onChange={e => setResetOwnerPassword(e.target.value)} maxLength={4} autoComplete="current-password" placeholder="Masukkan password Owner" style={{ width: "100%", padding: 9, border: "1px solid #CBD5E1", borderRadius: 7, marginBottom: 12 }} />
            <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 12 }}>
              <strong style={{ color: "#0F172A", fontSize: "0.88rem" }}>1. Reset All Database</strong>
              <p style={{ color: "#64748B", fontSize: "0.74rem", margin: "5px 0 9px" }}>Menghapus semua data operasional termasuk SKU, harga, stok, kategori, transaksi, pelanggan, supplier, pembelian, keuangan, dan pengaturan toko.</p>
              <button type="button" onClick={() => handleDatabaseReset("all_database")} disabled={resetButtonDisabled} className="kasirq-reset-action" style={{ width: "100%", padding: 10, borderRadius: 8, border: 0, background: resetButtonDisabled ? "#94A3B8" : "#991B1B", color: "#FFF", fontWeight: 700, cursor: resetButtonDisabled ? "not-allowed" : "pointer", opacity: resetButtonDisabled ? 0.62 : 1, transition: "transform 100ms ease, box-shadow 100ms ease, background 150ms ease" }}>{resettingScopedData ? "Memproses Reset..." : "Reset All Database"}</button>
            </div>
            <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 12, marginTop: 14 }}>
              <strong style={{ color: "#0F172A", fontSize: "0.88rem" }}>2. Reset Database Transaksi</strong>
              <p style={{ color: "#64748B", fontSize: "0.74rem", margin: "5px 0 9px" }}>Menghapus transaksi, pelanggan, supplier, pembelian, keuangan, piutang, mutasi stok, relasi supplier-SKU, dan pengaturan. Semua SKU, harga, stok, serta kategori tetap utuh.</p>
              <button type="button" onClick={() => handleDatabaseReset("operational_database")} disabled={resetButtonDisabled} className="kasirq-reset-action" style={{ width: "100%", padding: 10, borderRadius: 8, border: 0, background: resetButtonDisabled ? "#94A3B8" : "#B91C1C", color: "#FFF", fontWeight: 700, cursor: resetButtonDisabled ? "not-allowed" : "pointer", opacity: resetButtonDisabled ? 0.62 : 1, transition: "transform 100ms ease, box-shadow 100ms ease, background 150ms ease" }}>{resettingScopedData ? "Memproses Reset..." : "Reset Database Transaksi"}</button>
            </div>
            <p style={{ color: databaseBackupProof && excelBackupProof ? "#047857" : "#92400E", background: databaseBackupProof && excelBackupProof ? "#ECFDF5" : "#FFFBEB", border: `1px solid ${databaseBackupProof && excelBackupProof ? "#A7F3D0" : "#FDE68A"}`, borderRadius: 8, padding: 9, fontSize: "0.72rem", marginTop: 12 }}>{databaseBackupProof && excelBackupProof ? "Kedua backup tervalidasi. Isi ID dan password Owner untuk melanjutkan." : "Kedua tombol reset terkunci sampai Backup Database DAN Backup Excel selesai."}</p>
          </div>

        </div>

      </div>
    </div>
  );
}