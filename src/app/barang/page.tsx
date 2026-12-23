"use client";

import { useState, useEffect } from "react";

export default function BarangPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [stockModalProduct, setStockModalProduct] = useState<any>(null);
  const [stockMovements, setStockMovements] = useState<any[]>([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockSaving, setStockSaving] = useState(false);
  const [stockType, setStockType] = useState<"IN" | "OUT" | "ADJUSTMENT">("IN");
  const [stockAmount, setStockAmount] = useState<number | "">("");
  const [stockNote, setStockNote] = useState("");
  const [stockError, setStockError] = useState("");

  // Form State
  const [skuCode, setSkuCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Umum");
  const [buyPrice, setBuyPrice] = useState<number | "">("");
  const [retailPrice, setRetailPrice] = useState<number | "">("");
  const [wholesalePrice, setWholesalePrice] = useState<number | "">("");
  const [stock, setStock] = useState<number | "">("");
  const [unit, setUnit] = useState("kg");

  const loadProducts = async () => {
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "Gagal memuat produk.");
      }
      setProducts(result.data);
      localStorage.setItem("tw_products", JSON.stringify(result.data));
    } catch (error) {
      const saved = localStorage.getItem("tw_products");
      if (saved) {
        try { setProducts(JSON.parse(saved)); } catch { setProducts([]); }
      }
    }
  };

  useEffect(() => {
    loadProducts();
    fetch("/api/suppliers", { cache: "no-store" }).then(r => r.json()).then(r => { if (r.success && Array.isArray(r.data)) setSuppliers(r.data); }).catch(() => {});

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

  const handleOpenAdd = () => {
    setEditData(null);
    setSkuCode("TW-" + Math.floor(100000 + Math.random() * 900000));
    setName("");
    setCategory("Umum");
    setBuyPrice("");
    setRetailPrice("");
    setWholesalePrice("");
    setStock("");
    setUnit("kg");
    setSelectedSupplierId("");
    setModalOpen(true);
  };

  const handleOpenEdit = (prod: any) => {
    setEditData(prod);
    setSkuCode(prod.skuCode || "");
    setName(prod.name || "");
    setCategory(prod.category || "Umum");
    setBuyPrice(prod.buyPrice || "");
    setRetailPrice(prod.retailPrice || prod.sellPrice || "");
    setWholesalePrice(prod.wholesalePrice || "");
    setStock(prod.stock || "");
    setUnit(prod.unit || "kg");
    setSelectedSupplierId(prod.suppliers?.[0]?.id || "");
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !skuCode.trim()) {
      alert("SKU dan nama barang wajib diisi!");
      return;
    }

    const payload = {
      skuCode: skuCode.trim(),
      name: name.trim(),
      category: category.trim() || "Umum",
      buyPrice: Number(buyPrice) || 0,
      retailPrice: Number(retailPrice) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      stock: Number(stock) || 0,
      ...(editData ? { expectedStock: Number(editData.stock ?? 0) } : {}),
      unit: unit.trim() || "kg",
    };

    try {
      const response = await fetch(
        editData ? `/api/products/${encodeURIComponent(editData.skuCode)}` : "/api/products",
        {
          method: editData ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || "Gagal menyimpan produk.");
        return;
      }
      if (selectedSupplierId) {
        const linkResponse = await fetch(`/api/suppliers/${encodeURIComponent(selectedSupplierId)}/products`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: skuCode.trim() }) });
        const linkResult = await linkResponse.json();
        if (!linkResponse.ok || !linkResult.success) throw new Error(linkResult.error || "Produk tersimpan, tetapi hubungan supplier gagal disimpan.");
      }
      setModalOpen(false);
      await loadProducts();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Koneksi gagal. Periksa kembali penyimpanan barang dan hubungan supplier.");
    }
  };

  const handleDelete = async (sku: string) => {
    if (!confirm("Produk akan diarsipkan. SKU dan riwayat transaksi tetap dipertahankan. Lanjutkan?")) return;
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(sku)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || "Gagal mengarsipkan produk.");
        return;
      }
      await loadProducts();
    } catch {
      alert("Koneksi gagal. Produk belum diubah.");
    }
  };

  const openStockHistory = async (product: any) => {
    setStockModalProduct(product);
    setStockMovements([]);
    setStockError("");
    setStockType("IN");
    setStockAmount("");
    setStockNote("");
    setStockLoading(true);
    try {
      const response = await fetch("/api/products/" + encodeURIComponent(product.skuCode) + "/stock", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.movements)) throw new Error(result.error || "Riwayat stok gagal dimuat.");
      setStockMovements(result.movements);
    } catch (error) {
      setStockError(error instanceof Error ? error.message : "Riwayat stok gagal dimuat.");
    } finally {
      setStockLoading(false);
    }
  };

  const submitStockMovement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!stockModalProduct || stockAmount === "" || !Number.isFinite(Number(stockAmount)) || Number(stockAmount) < 0 || (stockType !== "ADJUSTMENT" && Number(stockAmount) <= 0)) {
      setStockError(stockType === "ADJUSTMENT" ? "Target stok harus nol atau lebih." : "Jumlah stok harus lebih besar dari nol.");
      return;
    }
    setStockSaving(true);
    setStockError("");
    try {
      const response = await fetch("/api/products/" + encodeURIComponent(stockModalProduct.skuCode) + "/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: stockType,
          ...(stockType === "ADJUSTMENT" ? { targetStock: Number(stockAmount) } : { quantity: Number(stockAmount) }),
          note: stockNote.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.error || "Perubahan stok gagal disimpan.");
      await loadProducts();
      const updatedProduct = result.product
        ? { ...stockModalProduct, ...result.product, skuCode: stockModalProduct.skuCode }
        : stockModalProduct;
      await openStockHistory(updatedProduct);
      setStockAmount("");
      setStockNote("");
    } catch (error) {
      setStockError(error instanceof Error ? error.message : "Perubahan stok gagal disimpan.");
    } finally {
      setStockSaving(false);
    }
  };

  const filteredProducts = products.filter((p) =>
    (p.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.skuCode || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const categoryOrder = ["Sembako", "Obat - Obatan", "Minuman", "Isi Ulang / Refil", "Snack", "Bumbu Dapur", "Rokok", "Perawatan Tubuh", "Kebersihan Rumah Tangga", "Alat Mandi", "Alat & Perkakas", "Lainnya"];
  const categoryRank = (value: string) => {
    const normalized = (value || "Lainnya").trim().toLocaleLowerCase("id-ID");
    const index = categoryOrder.findIndex((item) => item.toLocaleLowerCase("id-ID") === normalized);
    return index === -1 ? categoryOrder.length : index;
  };
  const sortedFilteredProducts = [...filteredProducts].sort((a, b) => {
    const categoryDifference = categoryRank(a.category) - categoryRank(b.category);
    if (categoryDifference !== 0) return categoryDifference;
    const categoryNameDifference = (a.category || "Lainnya").localeCompare(b.category || "Lainnya", "id");
    if (categoryNameDifference !== 0) return categoryNameDifference;
    return (a.name || "").localeCompare(b.name || "", "id", { sensitivity: "base" });
  });

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>MANAJEMEN BARANG &amp; KATALOG</strong>
          </div>
          <div className="tw-topbar-right" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              type="button"
              onClick={handleOpenAdd}
              style={{ background: "#059669", color: "#fff", border: "none", padding: "6px 12px", borderRadius: "6px", fontSize: "0.8rem", fontWeight: "600", cursor: "pointer" }}
            >
              + Tambah Barang
            </button>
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

      <div className="tw-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
        
        {/* KARTU UTAMA DAFTAR BARANG */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <span style={{ fontSize: "1rem", color: "#0F172A", fontWeight: "600" }}>Daftar Inventaris Produk [{filteredProducts.length}]</span>
            <input
              type="text"
              placeholder="Cari nama barang atau SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ padding: "8px 12px", width: "260px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", fontSize: "0.85rem", color: "#0F172A", fontWeight: "500" }}
            />
          </div>

          <div style={{ overflowX: "auto", maxHeight: "500px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                  <th style={{ padding: "10px", fontWeight: "600" }}>SKU / Kategori</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Nama Barang</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Supplier</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Stok</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Harga Modal</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Harga Retail (R)</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Harga Grosir (G)</th>
                  <th style={{ padding: "10px", textAlign: "center", fontWeight: "600" }}>Tambahan</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: "30px", textAlign: "center", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                      Belum ada data barang atau produk ditemukan.
                    </td>
                  </tr>
                ) : (
                  sortedFilteredProducts.map((p, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9", transition: "background 0.2s" }}>
                      <td style={{ padding: "10px" }}>
                        <span style={{ color: "#0284C7", display: "block", fontSize: "0.8rem", fontWeight: "600" }}>{p.skuCode}</span>
                        <span style={{ color: "#64748B", fontSize: "0.75rem", fontWeight: "500" }}>{p.category || "Umum"}</span>
                      </td>
                      <td style={{ padding: "10px", color: "#0F172A", fontWeight: "600" }}>{p.name}</td>
                      <td style={{ padding: "10px", color: "#475569", fontWeight: "500" }}>{Array.isArray(p.suppliers) && p.suppliers.length ? p.suppliers.map((supplier: any) => supplier.name).join(", ") : "-"}</td>
                      <td style={{ padding: "10px", color: "#0F172A", fontWeight: "500" }}>{p.stock} {p.unit || "kg"}</td>
                      <td style={{ padding: "10px", color: "#475569", fontWeight: "500" }}>Rp {Number(p.buyPrice || 0).toLocaleString("id-ID")}</td>
                      <td style={{ padding: "10px", color: "#059669", fontWeight: "600" }}>Rp {Number(p.retailPrice || p.sellPrice || 0).toLocaleString("id-ID")}</td>
                      <td style={{ padding: "10px", color: "#D97706", fontWeight: "600" }}>Rp {Number(p.wholesalePrice || 0).toLocaleString("id-ID")}</td>
                      <td style={{ padding: "10px", textAlign: "center", display: "flex", justifyContent: "center", gap: "6px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => openStockHistory(p)}
                          style={{ padding: "4px 10px", background: "#0F766E", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "0.75rem", fontWeight: "600" }}
                        >
                          Stok
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          style={{ padding: "4px 10px", background: "#0284C7", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "0.75rem", fontWeight: "600" }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.skuCode)}
                          style={{ padding: "4px 10px", background: "#DC2626", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "0.75rem", fontWeight: "600" }}
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </div>

      </div>

      {stockModalProduct && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2100, padding: 16 }}>
          <div style={{ width: "100%", maxWidth: 680, maxHeight: "90vh", overflowY: "auto", background: "#fff", border: "1px solid #CBD5E1", borderRadius: 12, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: 700 }}>Riwayat & Penyesuaian Stok</h2>
                <p style={{ margin: "4px 0 0", color: "#64748B", fontSize: "0.8rem" }}>{stockModalProduct.name} · {stockModalProduct.skuCode} · Stok saat ini: {stockModalProduct.stock} {stockModalProduct.unit || "kg"}</p>
              </div>
              <button type="button" onClick={() => setStockModalProduct(null)} style={{ border: 0, background: "transparent", color: "#64748B", fontSize: "1.2rem", cursor: "pointer" }}>✕</button>
            </div>
            {stockError && <div role="alert" style={{ padding: 10, borderRadius: 8, color: "#991B1B", background: "#FEF2F2", border: "1px solid #FECACA", fontSize: "0.82rem" }}>{stockError}</div>}
            <form onSubmit={submitStockMovement} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, alignItems: "end" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 5, color: "#334155", fontSize: "0.8rem" }}>Jenis mutasi
                <select value={stockType} onChange={e => setStockType(e.target.value as "IN" | "OUT" | "ADJUSTMENT")} style={{ padding: 9, border: "1px solid #CBD5E1", borderRadius: 6, background: "#fff" }}>
                  <option value="IN">Stok masuk</option><option value="OUT">Stok keluar</option><option value="ADJUSTMENT">Sesuaikan ke stok aktual</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 5, color: "#334155", fontSize: "0.8rem" }}>{stockType === "ADJUSTMENT" ? "Target stok akhir" : "Jumlah"}
                <input type="number" min="0" step="0.01" value={stockAmount} onChange={e => setStockAmount(e.target.value === "" ? "" : Number(e.target.value))} required style={{ padding: 9, border: "1px solid #CBD5E1", borderRadius: 6 }} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 5, color: "#334155", fontSize: "0.8rem" }}>Catatan
                <input value={stockNote} onChange={e => setStockNote(e.target.value)} maxLength={180} placeholder="Opsional" style={{ padding: 9, border: "1px solid #CBD5E1", borderRadius: 6 }} />
              </label>
              <button type="submit" disabled={stockSaving} style={{ padding: "10px 14px", background: stockSaving ? "#94A3B8" : "#0F766E", color: "#fff", border: 0, borderRadius: 6, fontWeight: 600, cursor: stockSaving ? "wait" : "pointer" }}>{stockSaving ? "Menyimpan..." : "Simpan Mutasi"}</button>
            </form>
            <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 12 }}>
              <h3 style={{ margin: "0 0 8px", color: "#0F172A", fontSize: "0.88rem", fontWeight: 700 }}>Riwayat Mutasi</h3>
              {stockLoading ? <p style={{ color: "#64748B", fontSize: "0.82rem" }}>Memuat riwayat...</p> : stockMovements.length === 0 ? <p style={{ color: "#64748B", fontSize: "0.82rem" }}>Belum ada riwayat mutasi stok.</p> : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                    <thead><tr style={{ textAlign: "left", color: "#475569", borderBottom: "1px solid #CBD5E1" }}><th style={{ padding: 8 }}>Tanggal</th><th style={{ padding: 8 }}>Jenis</th><th style={{ padding: 8 }}>Perubahan</th><th style={{ padding: 8 }}>Sumber / Catatan</th></tr></thead>
                    <tbody>{stockMovements.map((movement, index) => (
                      <tr key={movement.id || index} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={{ padding: 8, whiteSpace: "nowrap" }}>{movement.created_at ? new Date(movement.created_at).toLocaleString("id-ID") : "-"}</td>
                        <td style={{ padding: 8 }}>{movement.type || "-"}</td>
                        <td style={{ padding: 8, fontWeight: 600, color: Number(movement.quantity) < 0 ? "#B91C1C" : "#047857" }}>{Number(movement.quantity || 0).toLocaleString("id-ID")} {stockModalProduct.unit || ""}</td>
                        <td style={{ padding: 8, maxWidth: 240, overflowWrap: "anywhere" }}>{movement.note || movement.source_type || "-"}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT BARANG */}
      {modalOpen && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: "16px" }}>
          <div style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", width: "100%", maxWidth: "450px", padding: "24px", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" }}>
            <span style={{ color: "#0F172A", display: "block", marginBottom: "14px", fontSize: "1.1rem", fontWeight: "600" }}>
              {editData ? "Edit Data Barang" : "Tambah Barang Baru"}
            </span>

            <form onSubmit={handleSaveProduct} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Kode SKU</label>
                <input
                  type="text"
                  value={skuCode}
                  onChange={(e) => setSkuCode(e.target.value)}
                  readOnly={!!editData}
                  title={editData ? "SKU tidak dapat diubah setelah terdaftar." : "Kode SKU untuk barang baru."}
                  style={{ width: "100%", padding: "8px 12px", background: editData ? "#F1F5F9" : "#F8FAFC", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500", cursor: editData ? "not-allowed" : "text" }}
                  required
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Barang</label>
                <input
                  type="text"
                  placeholder="Masukkan nama barang..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  required
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Supplier Barang (opsional)</label>
                <select value={selectedSupplierId} onChange={e => setSelectedSupplierId(e.target.value)} style={{ width: "100%", padding: "9px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem" }}>
                  <option value="">Belum ditentukan</option>
                  {suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </select>
                <small style={{ display: "block", color: "#64748B", marginTop: 4 }}>Supplier ini akan ditambahkan ke daftar pemasok SKU. Pemasok lain tetap dipertahankan.</small>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Kategori</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Satuan (Unit)</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Stok Awal</label>
                  <input
                    type="number"
                    step="any"
                    value={stock}
                    onChange={(e) => setStock(e.target.value === "" ? "" : Number(e.target.value))}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Harga Modal</label>
                  <input
                    type="number"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value === "" ? "" : Number(e.target.value))}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#059669", marginBottom: "4px", fontWeight: "600" }}>Harga Retail (R)</label>
                  <input
                    type="number"
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(e.target.value === "" ? "" : Number(e.target.value))}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #059669", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#D97706", marginBottom: "4px", fontWeight: "600" }}>Harga Grosir (G)</label>
                  <input
                    type="number"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value === "" ? "" : Number(e.target.value))}
                    style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #D97706", borderRadius: "6px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "10px" }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ background: "transparent", border: "1px solid #CBD5E1", color: "#475569", borderRadius: "6px", padding: "8px 14px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "600" }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{ background: "#059669", border: "none", color: "#FFFFFF", borderRadius: "6px", padding: "8px 16px", fontWeight: "600", cursor: "pointer", fontSize: "0.8rem" }}
                >
                  Simpan Barang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}