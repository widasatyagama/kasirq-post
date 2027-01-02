"use client";

import { useState, useEffect } from "react";

export default function PelangganPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [priceTier, setPriceTier] = useState<"retail" | "wholesale">("retail");
  const [isOnline, setIsOnline] = useState(true);
  const [message, setMessage] = useState("");
  const [editingCustomer, setEditingCustomer] = useState<any>(null);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editPriceTier, setEditPriceTier] = useState<"retail" | "wholesale">("retail");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadCustomers = async () => {
    try {
      const response = await fetch("/api/customers", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || "Gagal memuat data.");
      setCustomers(result.data);
      localStorage.setItem("tw_customers", JSON.stringify(result.data));
    } catch {
      const saved = localStorage.getItem("tw_customers");
      if (saved) { try { setCustomers(JSON.parse(saved)); } catch { setCustomers([]); } }
    }
  };

  useEffect(() => {
    void loadCustomers();
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleStorageChange = () => void loadCustomers();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const updatePriceTier = async (customer: any, nextTier: "retail" | "wholesale") => {
    const previousTier = customer.price_tier === "wholesale" ? "wholesale" : "retail";
    if (previousTier === nextTier) return;
    const optimistic = customers.map(item =>
      item.id === customer.id ? { ...item, price_tier: nextTier } : item
    );
    setCustomers(optimistic);
    localStorage.setItem("tw_customers", JSON.stringify(optimistic));
    try {
      const response = await fetch(`/api/customers/${encodeURIComponent(customer.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: customer.name, phone: customer.phone, address: customer.address, priceTier: nextTier }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Skema harga gagal diperbarui.");
      if (result.data) {
        const confirmed = optimistic.map(item => item.id === customer.id ? result.data : item);
        setCustomers(confirmed);
        localStorage.setItem("tw_customers", JSON.stringify(confirmed));
      }
    } catch (error) {
      const rolledBack = customers.map(item =>
        item.id === customer.id ? { ...item, price_tier: previousTier } : item
      );
      setCustomers(rolledBack);
      localStorage.setItem("tw_customers", JSON.stringify(rolledBack));
      alert(error instanceof Error ? error.message : "Skema harga gagal diperbarui.");
    }
  };

  const openCustomerEditor = (customer: any) => {
    setEditingCustomer(customer); setEditName(customer.name || ""); setEditAddress(customer.address || ""); setEditPhone(customer.phone || ""); setEditPriceTier(customer.price_tier === "wholesale" ? "wholesale" : "retail");
  };

  const handleEditCustomer = async (e: React.FormEvent) => {
    e.preventDefault(); if (!editingCustomer || !editName.trim()) return; setSavingEdit(true);
    try {
      const response = await fetch("/api/customers/" + encodeURIComponent(editingCustomer.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: editName.trim(), address: editAddress.trim(), phone: editPhone.trim(), priceTier: editPriceTier }) });
      const result = await response.json(); if (!response.ok || !result.success) { alert(result.error || "Gagal memperbarui pelanggan."); return; }
      const updated = customers.map(customer => customer.id === editingCustomer.id ? result.data : customer); setCustomers(updated); localStorage.setItem("tw_customers", JSON.stringify(updated)); setEditingCustomer(null);
    } catch { alert("Koneksi gagal. Perubahan pelanggan belum dipastikan tersimpan."); } finally { setSavingEdit(false); }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      alert("Nama dan nomor telepon wajib diisi!");
      return;
    }
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), address: address.trim() || null, priceTier }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        alert(result.error || "Gagal menyimpan data.");
        return;
      }
      await loadCustomers();
      setMessage("Pelanggan berhasil disimpan!");
      setName("");
      setAddress("");
      setPhone("");
      setPriceTier("retail");
      setTimeout(() => setMessage(""), 3000);
    } catch {
      alert("Koneksi gagal. Data belum tersimpan ke server.");
    }
  };

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      <div className="tw-content" style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "20px", padding: "24px" }}>
        
        {/* FORM TAMBAH PELANGGAN */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", height: "fit-content", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Tambah Pelanggan Baru</h3>

          {message && (
            <div style={{ padding: "12px", background: "#D1FAE5", color: "#065F46", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #A7F3D0" }}>
              ✓ {message}
            </div>
          )}

          <form onSubmit={handleAddCustomer} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nama Pelanggan</label>
              <input
                type="text"
                placeholder="Contoh: Alexander..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Alamat Pelanggan</label>
              <input
                type="text"
                placeholder="Contoh: Kota, Provinsi..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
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

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Skema Harga Pelanggan</label>
              <select value={priceTier} onChange={(e) => setPriceTier(e.target.value as "retail" | "wholesale")} style={{ width: "100%", padding: "9px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem" }}>
                <option value="retail">Harga Eceran</option>
                <option value="wholesale">Harga Grosir</option>
              </select>
              <small style={{ display: "block", color: "#64748B", marginTop: 4 }}>Harga akan otomatis dipakai saat pelanggan dipilih di Kasir.</small>
            </div>

            <button type="submit" className="tw-btn tw-btn-primary" style={{ padding: "12px", fontWeight: "600", marginTop: "8px", cursor: "pointer", background: "#059669", color: "#fff", border: "none", borderRadius: "8px", fontSize: "0.9rem" }}>
              Simpan Pelanggan
            </button>
          </form>
        </div>

        {/* TABEL DATA PELANGGAN */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Daftar Pelanggan</h3>
          </div>

          <div style={{ overflowX: "auto", maxHeight: "450px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                  <th style={{ padding: "10px", fontWeight: "600", textAlign: "left", whiteSpace: "nowrap" }}>Nama Pelanggan</th>
                  <th style={{ padding: "10px", fontWeight: "600", textAlign: "left", whiteSpace: "nowrap" }}>Alamat</th>
                  <th style={{ padding: "10px", fontWeight: "600", textAlign: "center", whiteSpace: "nowrap" }}>No. Telepon</th>
                  <th style={{ padding: "10px", fontWeight: "600", textAlign: "center", whiteSpace: "nowrap" }}>Skema Harga</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: "30px", textAlign: "center", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                      Belum ada data pelanggan terdaftar.
                    </td>
                  </tr>
                ) : (
                  customers.map((c, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9", transition: "background 0.2s" }}>
                      <td style={{ padding: "10px", fontWeight: "600", color: "#0F172A", textAlign: "left" }}><button type="button" onClick={() => openCustomerEditor(c)} title="Klik nama untuk edit pelanggan" style={{ padding: 0, border: 0, background: "transparent", color: "#0F172A", font: "inherit", fontWeight: 600, cursor: "pointer", textAlign: "left" }}>{c.name}</button></td>
                      <td style={{ padding: "10px", color: "#64748B", fontWeight: "500", textAlign: "left" }}>{c.address || "-"}</td>
                      <td style={{ padding: "10px", color: "#0284C7", fontWeight: "600", textAlign: "center" }}>{c.phone || "-"}</td>
                      <td style={{ padding: "10px", textAlign: "center" }}><select value={c.price_tier === "wholesale" ? "wholesale" : "retail"} onChange={e => void updatePriceTier(c, e.target.value as "retail" | "wholesale")} style={{ padding: "6px 8px", border: "1px solid #CBD5E1", borderRadius: 6, color: c.price_tier === "wholesale" ? "#B45309" : "#047857", fontWeight: 600, background: "#fff" }}><option value="retail">Harga Eceran</option><option value="wholesale">Harga Grosir</option></select></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {editingCustomer && (
          <div style={{ position: "fixed", inset: 0, zIndex: 3000, background: "rgba(15,23,42,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <form onSubmit={handleEditCustomer} style={{ width: "100%", maxWidth: 440, background: "#fff", borderRadius: 12, padding: 22, display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 12px 36px rgba(0,0,0,.2)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><strong style={{ color: "#0F172A" }}>Edit Pelanggan</strong><button type="button" onClick={() => setEditingCustomer(null)} style={{ border: 0, background: "transparent", color: "#64748B", fontSize: 20, cursor: "pointer" }}>×</button></div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Nama Pelanggan *<input required value={editName} onChange={e => setEditName(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} /></label>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Alamat<input value={editAddress} onChange={e => setEditAddress(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} /></label>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>No. Telepon / WhatsApp<input value={editPhone} onChange={e => setEditPhone(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} /></label>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Skema Harga<select value={editPriceTier} onChange={e => setEditPriceTier(e.target.value as "retail" | "wholesale")} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A", background: "#fff" }}><option value="retail">Harga Eceran</option><option value="wholesale">Harga Grosir</option></select></label>
              <button disabled={savingEdit} type="submit" style={{ padding: 11, border: 0, borderRadius: 7, background: "#059669", color: "#fff", fontWeight: 700, cursor: savingEdit ? "wait" : "pointer" }}>{savingEdit ? "Menyimpan..." : "Simpan Perubahan"}</button>
            </form>
          </div>
        )}

      </div>
    </div>
  );
}