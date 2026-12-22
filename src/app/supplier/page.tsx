"use client";

import { useState, useEffect } from "react";

export default function SupplierPage() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [message, setMessage] = useState("");
  const [products, setProducts] = useState<any[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [linkedProductIds, setLinkedProductIds] = useState<string[]>([]);
  const [savingLinks, setSavingLinks] = useState(false);

  const loadSuppliers = async () => {
    try {
      const response = await fetch("/api/suppliers", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || "Gagal memuat data.");
      setSuppliers(result.data);
      localStorage.setItem("tw_suppliers", JSON.stringify(result.data));
    } catch {
      const saved = localStorage.getItem("tw_suppliers");
      if (saved) { try { setSuppliers(JSON.parse(saved)); } catch { setSuppliers([]); } }
    }
  };

  useEffect(() => {
    void loadSuppliers();
    fetch("/api/products", { cache: "no-store" }).then(r => r.json()).then(r => { if (r.success && Array.isArray(r.data)) setProducts(r.data); }).catch(() => {});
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

  useEffect(() => {
    if (!selectedSupplierId) { setLinkedProductIds([]); return; }
    fetch(`/api/suppliers/${encodeURIComponent(selectedSupplierId)}/products`, { cache: "no-store" }).then(r => r.json()).then(r => { if (r.success && Array.isArray(r.data)) setLinkedProductIds(r.data); }).catch(() => setLinkedProductIds([]));
  }, [selectedSupplierId]);

  const saveProductLinks = async () => {
    if (!selectedSupplierId) return;
    setSavingLinks(true);
    try {
      const response = await fetch(`/api/suppliers/${encodeURIComponent(selectedSupplierId)}/products`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productIds: linkedProductIds }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Gagal menyimpan hubungan barang.");
      setMessage("Hubungan barang dan supplier berhasil disimpan.");
    } catch (error) { alert(error instanceof Error ? error.message : "Gagal menyimpan hubungan barang."); }
    finally { setSavingLinks(false); }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      alert("Nama dan nomor telepon wajib diisi!");
      return;
    }
    try {
      const response = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), address: contact.trim() || null }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || "Gagal menyimpan data.");
        return;
      }
      await loadSuppliers();
      setMessage("Supplier berhasil disimpan!");
      setName("");
      setContact("");
      setPhone("");
      setTimeout(() => setMessage(""), 3000);
    } catch {
      alert("Koneksi gagal. Data belum tersimpan ke server.");
    }
  };

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>MANAJEMEN SUPPLIER</strong>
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

      <div className="tw-content" style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "20px", padding: "24px" }}>
        
        {/* FORM TAMBAH SUPPLIER */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", height: "fit-content", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Tambah Supplier Baru</h3>

          {message && (
            <div style={{ padding: "12px", background: "#D1FAE5", color: "#065F46", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #A7F3D0" }}>
              ✓ {message}
            </div>
          )}

          <form onSubmit={handleAddSupplier} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Supplier</label>
              <input
                type="text"
                placeholder="Contoh: Merchant Online/Offline..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Alamat Supplier</label>
              <input
                type="text"
                placeholder="Contoh: Kota/Provinsi..."
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>No. Telepon / WhatsApp</label>
              <input
                type="text"
                placeholder="Contoh: 08129876xxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <button type="submit" className="tw-btn tw-btn-primary" style={{ padding: "12px", fontWeight: "600", marginTop: "8px", cursor: "pointer", background: "#059669", color: "#fff", border: "none", borderRadius: "8px", fontSize: "0.9rem" }}>
              Simpan Supplier
            </button>
          </form>
        </div>

        {/* TABEL DATA SUPPLIER */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Daftar Supplier [{suppliers.length}]</h3>
          </div>

          <div style={{ overflowX: "auto", maxHeight: "450px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Nama Supplier</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Alamat / Kontak</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>No. Telepon</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ padding: "30px", textAlign: "center", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                      Belum ada data supplier terdaftar.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9", transition: "background 0.2s" }}>
                      <td style={{ padding: "10px", fontWeight: "600", color: "#0F172A" }}>{s.name}</td>
                      <td style={{ padding: "10px", color: "#64748B", fontWeight: "500" }}>{s.contact || "-"}</td>
                      <td style={{ padding: "10px", color: "#0284C7", fontWeight: "600" }}>{s.phone || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="tw-card" style={{ gridColumn: "1 / -1", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "12px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: 700 }}>Hubungkan Barang ke Supplier</h3>
          <label style={{ display: "flex", flexDirection: "column", gap: 5, color: "#334155", fontSize: "0.82rem" }}>Pilih supplier
            <select value={selectedSupplierId} onChange={e => setSelectedSupplierId(e.target.value)} style={{ padding: 9, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A", background: "#fff" }}>
              <option value="">Pilih supplier</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {selectedSupplierId && <div style={{ maxHeight: 280, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 8 }}>
            {products.map(product => <label key={product.skuCode} style={{ display: "flex", alignItems: "center", gap: 8, padding: 9, border: "1px solid #E2E8F0", borderRadius: 7, color: "#334155", fontSize: "0.82rem" }}>
              <input type="checkbox" checked={linkedProductIds.includes(product.skuCode)} onChange={e => setLinkedProductIds(current => e.target.checked ? [...current, product.skuCode] : current.filter(id => id !== product.skuCode))} />
              <span><strong>{product.skuCode}</strong> — {product.name}</span>
            </label>)}
          </div>}
          <button type="button" disabled={!selectedSupplierId || savingLinks} onClick={() => void saveProductLinks()} style={{ alignSelf: "flex-start", padding: "10px 14px", border: 0, borderRadius: 7, background: !selectedSupplierId || savingLinks ? "#94A3B8" : "#059669", color: "#fff", fontWeight: 600 }}>{savingLinks ? "Menyimpan..." : "Simpan Hubungan Barang"}</button>
          <small style={{ color: "#64748B" }}>Satu supplier dapat memasok banyak SKU dan satu SKU dapat dihubungkan ke beberapa supplier.</small>
        </div>
      </div>
    </div>
  );
}