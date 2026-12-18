"use client";

import { useState, useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";

export default function KodeBarangPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [skuCode, setSkuCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Sembako");
  const [buyPrice, setBuyPrice] = useState<number | "">("");
  const [retailPrice, setRetailPrice] = useState<number | "">("");
  const [wholesalePrice, setWholesalePrice] = useState<number | "">("");
  const [stock, setStock] = useState<number | "">("");
  const [unit, setUnit] = useState("kg");
  const [searchTerm, setSearchTerm] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [message, setMessage] = useState("");
  
  // State tambahan untuk Scan Kamera HP
  const [isScanning, setIsScanning] = useState(false);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  const skuInputRef = useRef<HTMLInputElement>(null);

  const loadProducts = async () => {
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || "Gagal memuat produk.");
      setProducts(result.data);
      localStorage.setItem("tw_products", JSON.stringify(result.data));
    } catch {
      const saved = localStorage.getItem("tw_products");
      if (saved) { try { setProducts(JSON.parse(saved)); } catch { setProducts([]); } }
    }
  };

  useEffect(() => {
    void loadProducts();
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleStorageChange = () => void loadProducts();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("storage", handleStorageChange);
    skuInputRef.current?.focus();
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", handleStorageChange);
      if (scannerRef.current) scannerRef.current.clear().catch(() => {});
    };
  }, []);

  const handleGenerateUniqueSku = () => {
    const randomCode = "TW-" + Math.floor(100000 + Math.random() * 900000);
    setSkuCode(randomCode);
    handleSkuChange(randomCode);
    setMessage(`ℹ️ Kode SKU unik berhasil digenerate: ${randomCode}`);
    if (skuInputRef.current) {
      skuInputRef.current.focus();
    }
  };

  const toggleCameraScanner = () => {
    if (isScanning) {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
      setIsScanning(false);
    } else {
      setIsScanning(true);
      setTimeout(() => {
        const scanner = new Html5QrcodeScanner(
          "reader-kode",
          { fps: 10, qrbox: { width: 250, height: 150 } },
          false
        );
        scanner.render(
          (decodedText) => {
            setSkuCode(decodedText);
            handleSkuChange(decodedText);
            scanner.clear().catch(() => {});
            scannerRef.current = null;
            setIsScanning(false);
          },
          (error) => {}
        );
        scannerRef.current = scanner;
      }, 150);
    }
  };

  const handleSkuChange = (val: string) => {
    setSkuCode(val);
    const found = products.find((p) => (p.skuCode || p.skucode)?.toLowerCase() === val.trim().toLowerCase());
    if (found) {
      setName(found.name || "");
      setCategory(found.category || "Sembako");
      setBuyPrice(found.buyPrice !== undefined ? found.buyPrice : (found.buyprice !== undefined ? found.buyprice : ""));
      setRetailPrice(found.retailPrice !== undefined ? found.retailPrice : (found.retailprice !== undefined ? found.retailprice : ""));
      setWholesalePrice(found.wholesalePrice !== undefined ? found.wholesalePrice : (found.wholesaleprice !== undefined ? found.wholesaleprice : ""));
      setStock(found.stock !== undefined ? found.stock : "");
      setUnit(found.unit || "kg");
      setMessage(`ℹ️ SKU "${val}" sudah terdaftar. Mode Update aktif.`);
    } else {
      setMessage("");
    }
  };


  const handleSaveSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuCode.trim() || !name.trim() || retailPrice === "" || wholesalePrice === "") {
      alert("Mohon lengkapi Kode SKU, Nama Barang, Harga Retail, dan Harga Grosir!");
      return;
    }
    const cleanSku = skuCode.trim();
    const existingProduct = products.find((p) => (p.skuCode || p.skucode)?.toLowerCase() === cleanSku.toLowerCase());
    if (existingProduct) {
      alert("SKU sudah terdaftar. Untuk mengubah data barang, gunakan modul Barang.");
      return;
    }
    const existing = false;
    const payload = {
      skuCode: cleanSku,
      name: name.trim(),
      category: category || "Sembako",
      buyPrice: buyPrice === "" ? 0 : Number(buyPrice),
      retailPrice: Number(retailPrice),
      wholesalePrice: Number(wholesalePrice),
      stock: stock === "" ? 0 : Number(stock),
      unit: unit || "kg",
      // RPC uses optimistic concurrency for stock edits. Send the stock value
      // originally loaded for this SKU so ordinary name/price edits don't
      // fail with STALE_STOCK when expectedStock is omitted.
      ...(existingProduct ? { expectedStock: Number(existingProduct.stock ?? 0) } : {}),
    };
    if ([payload.buyPrice, payload.retailPrice, payload.wholesalePrice, payload.stock].some((value) => !Number.isFinite(value) || value < 0)) {
      alert("Harga dan stok harus berupa angka nol atau lebih.");
      return;
    }
    try {
      const response = await fetch(existing ? `/api/products/${encodeURIComponent(cleanSku)}` : "/api/products", {
        method: existing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || "Gagal menyimpan SKU.");
        return;
      }
      await loadProducts();
      setMessage(existing ? `✓ Master SKU ${cleanSku} berhasil diperbarui!` : `✓ Master SKU ${cleanSku} berhasil diregistrasi!`);
      setSkuCode(""); setName(""); setCategory("Sembako"); setBuyPrice(""); setRetailPrice(""); setWholesalePrice(""); setStock(""); setUnit("kg");
      setTimeout(() => setMessage(""), 4000);
      skuInputRef.current?.focus();
    } catch {
      alert("Koneksi gagal. SKU belum dipastikan tersimpan.");
    }
  };


  const filteredProducts = products.filter(
    (p) =>
      p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.skuCode || p.skucode)?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="tw-main master-sku-page" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>MASTER KODE BARANG</strong>
          </div>
          <div className="tw-topbar-right" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span
              className="tw-live-badge"
              style={{
                backgroundColor: isOnline ? "#D1FAE5" : "#FEE2E2",
                color: isOnline ? "#065F46" : "#991B1B",
                borderColor: isOnline ? "#A7F3D0" : "#FCA5A5",
                fontSize: "0.75rem",
                fontWeight: "600"
              }}
            >
              <span
                className="tw-status-dot"
                style={{
                  backgroundColor: isOnline ? "#059669" : "#DC2626",
                  boxShadow: isOnline ? "0 0 8px #059669" : "0 0 8px #DC2626",
                }}
              />
              {isOnline ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
        </div>
      </header>

      <div className="tw-content master-sku-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px", textAlign: "center" }}>
        
        {/* KARTU KIRI: FORM REGISTRASI / SKU */}
        <div className="tw-card master-sku-form" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px", width: "100%", boxSizing: "border-box", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)", textAlign: "center" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Registrasi / Scan SKU &amp; Stok Masuk</h3>

          {message && (
            <div style={{ padding: "10px", background: message.includes("ℹ️") || message.includes("✏️") ? "#E0F2FE" : "#D1FAE5", color: message.includes("ℹ️") || message.includes("✏️") ? "#0369A1" : "#065F46", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", border: message.includes("ℹ️") || message.includes("✏️") ? "1px solid #BAE6FD" : "1px solid #A7F3D0" }}>
              {message}
            </div>
          )}

          <form onSubmit={handleSaveSku} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                <label style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600" }}>Scan Barcode / QR / Kode SKU</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={handleGenerateUniqueSku}
                    style={{ background: "transparent", border: "none", color: "#0284C7", fontSize: "0.75rem", cursor: "pointer", textDecoration: "underline", padding: 0, fontWeight: "600" }}
                  >
                    + Generate Kode Unik
                  </button>
                  <button
                    type="button"
                    onClick={toggleCameraScanner}
                    style={{ background: isScanning ? "#DC2626" : "#059669", border: "none", color: "#fff", fontSize: "0.75rem", cursor: "pointer", padding: "2px 8px", borderRadius: "4px", fontWeight: "600" }}
                  >
                    {isScanning ? "Tutup Kamera" : "📷 Scan Kamera"}
                  </button>
                </div>
              </div>

              {isScanning && (
                <div style={{ marginBottom: "10px", background: "#FFFFFF", padding: "12px", borderRadius: "8px", border: "1px solid #CBD5E1", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
                  <div id="reader-kode" style={{ width: "100%" }}></div>
                </div>
              )}

              <input
                ref={skuInputRef}
                type="text"
                placeholder="Arahkan alat scan USB, ketik, atau scan kamera..."
                value={skuCode}
                onChange={(e) => handleSkuChange(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #0284C7", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Barang</label>
              <input
                type="text"
                placeholder="Contoh: Gula Pasir / Minyak Goreng..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                >
                  <option value="Sembako">Sembako</option>
                  <option value="Obat - Obatan">Obat - Obatan</option>
                  <option value="Minuman">Minuman</option>
                  <option value="Isi Ulang / Refil">Isi Ulang / Refil</option>
                  <option value="Snack">Snack</option>
                  <option value="Bumbu Dapur">Bumbu Dapur</option>
                  <option value="Rokok">Rokok</option>
                  <option value="Perawatan Tubuh">Perawatan Tubuh</option>
                  <option value="Kebersihan Rumah Tangga">Kebersihan Rumah Tangga</option>
                  <option value="Alat Mandi">Alat Mandi</option>
                  <option value="Alat & Perkakas">Alat & Perkakas</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Satuan Unit</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                >
                  <option value="kg">Kg (Kilogram)</option>
                  <option value="gram">Gram</option>
                  <option value="pcs">Pcs</option>
                  <option value="pack">Pack</option>
                  <option value="slop">Slop</option>
                  <option value="liter">Liter</option>
                  <option value="renceng">Renceng</option>
                  <option value="krat">Krat</option>
                  <option value="galon">Galon</option>
                  <option value="Lusin">Lusin</option>
                  <option value="dus">Dus</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Qty Stok Awal</label>
                <input
                  type="number"
                  step="any"
                  placeholder="0 atau 0.25"
                  value={stock}
                  onChange={(e) => setStock(e.target.value === "" ? "" : parseFloat(e.target.value))}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Harga Modal</label>
                <input
                  type="number"
                  placeholder="0"
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value === "" ? "" : Number(e.target.value))}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#059669", marginBottom: "4px", fontWeight: "600" }}>Harga Retail</label>
                <input
                  type="number"
                  placeholder="0"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value === "" ? "" : Number(e.target.value))}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #059669", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#D97706", marginBottom: "4px", fontWeight: "600" }}>Harga Grosir</label>
                <input
                  type="number"
                  placeholder="0"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value === "" ? "" : Number(e.target.value))}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #D97706", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                />
              </div>
            </div>

            <button type="submit" className="tw-btn tw-btn-primary" style={{ padding: "10px", fontWeight: "600", marginTop: "4px", background: "#059669", color: "#fff", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "0.9rem" }}>
              SIMPAN / UPDATE
            </button>
          </form>
        </div>

        {/* KARTU KANAN: DAFTAR MASTER SKU */}
        <div className="tw-card master-sku-list" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", width: "100%", boxSizing: "border-box", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)", textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Daftar Master SKU [{filteredProducts.length}]</h3>
            <input
              type="text"
              placeholder="Cari SKU / Nama Barang..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ padding: "6px 12px", borderRadius: "8px", border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#0F172A", fontSize: "0.85rem", width: "200px", fontWeight: "500" }}
            />
          </div>

          <div className="master-sku-scroll" style={{ overflowY: "auto", overflowX: "hidden", maxHeight: "500px", minHeight: "180px", overscrollBehavior: "contain" }}>
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.85rem", textAlign: "center" }}>
              <div>
                <div style={{ display: "none" }} />
                {filteredProducts.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#64748B", fontSize: "0.85rem", fontWeight: "500", border: "1px dashed #CBD5E1", borderRadius: "8px" }}>Belum ada master SKU terdaftar.</div>
                ) : (
                  filteredProducts.map((p, idx) => {
                    const codeVal = p.skuCode || p.skucode;
                    const retailVal = p.retailPrice !== undefined ? p.retailPrice : p.retailprice;
                    const wholesaleVal = p.wholesalePrice !== undefined ? p.wholesalePrice : p.wholesaleprice;

                    return (
                      <div key={codeVal || idx} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", padding: "14px 10px", border: "1px solid #E2E8F0", borderRadius: "10px", background: "#FFFFFF", width: "100%", boxSizing: "border-box" }}>
                        <div style={{ color: "#0284C7", fontWeight: "700", fontSize: "0.95rem", whiteSpace: "normal", overflowWrap: "anywhere", wordBreak: "normal", width: "100%" }}>{codeVal}</div>
                        <div style={{ color: "#0F172A", fontWeight: "600" }}>{p.name}</div>
                        <div style={{ color: "#64748B", fontSize: "0.8rem" }}>{p.category || "Sembako"} · {p.stock !== undefined ? p.stock : 0} {p.unit || "kg"}</div>
                        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "14px", fontSize: "0.82rem" }}>
                          <span style={{ color: "#059669", fontWeight: "600" }}>Retail: Rp {(retailVal || 0).toLocaleString("id-ID")}</span>
                          <span style={{ color: "#D97706", fontWeight: "600" }}>Grosir: Rp {(wholesaleVal || 0).toLocaleString("id-ID")}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

      </div>
      <style jsx>{`
        .master-sku-page .master-sku-content { align-items: stretch; }
        .master-sku-page .master-sku-form label,
        .master-sku-page .master-sku-form h3,
        .master-sku-page .master-sku-list h3 { text-align: center !important; display: block; }
        .master-sku-page .master-sku-form input,
        .master-sku-page .master-sku-form select { text-align: center; }
        .master-sku-page .master-sku-list > div:first-child { justify-content: center !important; }
        .master-sku-page .master-sku-list input { text-align: center; }
        .master-sku-page .master-sku-scroll { scrollbar-gutter: stable; }
      `}</style>
    </div>
  );
}