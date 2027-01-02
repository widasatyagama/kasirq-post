"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";

type Product = { skuCode: string; name: string; stock: number; unit: string; buyPrice: number; category?: string };
type Supplier = { id: string; name: string };
type Purchase = { id: string; invoice_number?: string; invoiceNumber?: string; total?: number; paid_amount?: number; remaining_amount?: number; payment_method?: string; due_date?: string | null; status?: string; created_at?: string; supplier?: { name?: string } | null; items?: any[] };
type DraftItem = { skuCode: string; quantity: string; unitCost: string };

const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);

export function PembelianPanel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"TUNAI" | "TEMPO">("TUNAI");
  const [dueDate, setDueDate] = useState("");
  const [linkedSkuCodes, setLinkedSkuCodes] = useState<string[]>([]);
  const [supplierLinksLoaded, setSupplierLinksLoaded] = useState(false);
  const [draft, setDraft] = useState<DraftItem[]>([{ skuCode: "", quantity: "1", unitCost: "" }]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [cameraScanIndex, setCameraScanIndex] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pRes, sRes, hRes] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }),
        fetch("/api/suppliers", { cache: "no-store" }),
        fetch("/api/purchases", { cache: "no-store" }),
      ]);
      const [p, s, h] = await Promise.all([pRes.json(), sRes.json(), hRes.json()]);
      if (!pRes.ok || !p.success || !Array.isArray(p.data)) throw new Error(p.error || "Produk gagal dimuat.");
      if (!sRes.ok || !s.success || !Array.isArray(s.data)) throw new Error(s.error || "Supplier gagal dimuat.");
      if (!hRes.ok || !h.success || !Array.isArray(h.data)) throw new Error(h.error || "Riwayat pembelian gagal dimuat.");
      setProducts(p.data);
      setSuppliers(s.data);
      setPurchases(h.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Data pembelian gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    setLinkedSkuCodes([]);
    setSupplierLinksLoaded(false);
    if (!supplierId) { setSupplierLinksLoaded(true); return; }
    fetch(`/api/suppliers/${encodeURIComponent(supplierId)}/products`, { cache: "no-store" })
      .then(r => r.json())
      .then(r => { if (!r.success || !Array.isArray(r.data)) throw new Error("Hubungan supplier gagal dimuat."); setLinkedSkuCodes(r.data); })
      .catch(e => setError(e instanceof Error ? e.message : "Hubungan supplier gagal dimuat."))
      .finally(() => setSupplierLinksLoaded(true));
  }, [supplierId]);

  const availableProducts = supplierId ? products.filter(product => linkedSkuCodes.includes(product.skuCode)) : products;

  useEffect(() => {
    if (cameraScanIndex === null) return;
    let scanner: Html5QrcodeScanner | null = null;
    let cancelled = false;
    const readerId = `purchase-barcode-reader-${cameraScanIndex}`;
    const timer = window.setTimeout(() => {
      if (cancelled || !document.getElementById(readerId)) return;
      try {
        scanner = new Html5QrcodeScanner(readerId, {
          fps: 12,
          qrbox: { width: 260, height: 140 },
          aspectRatio: 1.777,
          rememberLastUsedCamera: true,
        }, false);
        scanner.render((decodedText) => {
          const code = decodedText.trim();
          const product = products.find(item => item.skuCode.toLowerCase() === code.toLowerCase());
          if (!product) {
            setError("Barcode tidak cocok dengan SKU terdaftar. Periksa kode atau supplier yang dipilih.");
            return;
          }
          if (supplierId && !linkedSkuCodes.includes(product.skuCode)) {
            setError("SKU hasil scan belum dihubungkan ke supplier yang dipilih.");
            return;
          }
          setError("");
          setDraft(current => current.map((item, index) => index === cameraScanIndex ? { ...item, skuCode: product.skuCode, unitCost: "" } : item));
          setCameraScanIndex(null);
          scanner?.clear().catch(() => {});
        }, () => {});
      } catch {
        setCameraScanIndex(null);
        setError("Kamera tidak dapat dibuka. Periksa izin kamera dan gunakan HTTPS.");
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (scanner) scanner.clear().catch(() => {});
    };
  }, [cameraScanIndex, products, supplierId, linkedSkuCodes]);

  const total = useMemo(() => draft.reduce((sum, item) => {
    const product = products.find(p => p.skuCode === item.skuCode);
    const cost = item.unitCost.trim() === "" ? Number(product?.buyPrice ?? 0) : Number(item.unitCost);
    return sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, cost || 0);
  }, 0), [draft, products]);

  const updateItem = (index: number, patch: Partial<DraftItem>) => {
    setDraft(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (paymentMethod === "TEMPO" && (!supplierId || !dueDate)) { setError("Pembelian tempo wajib memilih supplier dan tanggal jatuh tempo."); return; }
    if (!draft.length || draft.some(item => !item.skuCode || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0 || (item.unitCost.trim() !== "" && (!Number.isFinite(Number(item.unitCost)) || Number(item.unitCost) < 0)))) {
      setError("Pilih SKU dan isi jumlah serta harga modal yang valid pada setiap baris.");
      return;
    }
    const skuList = draft.map(x => x.skuCode);
    if (new Set(skuList).size !== skuList.length) {
      setError("SKU yang sama terpilih lebih dari sekali. Gabungkan jumlahnya dalam satu baris.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceNumber: invoiceNumber.trim(),
          supplierId: supplierId || null,
          paymentMethod,
          dueDate: paymentMethod === "TEMPO" ? dueDate : null,
          items: draft.map(item => ({
            skuCode: item.skuCode,
            quantity: Number(item.quantity),
            unitCost: item.unitCost.trim() === "" ? null : Number(item.unitCost),
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Pembelian gagal disimpan.");
      setMessage("Pembelian berhasil disimpan. Stok dan catatan keuangan telah diperbarui.");
      setInvoiceNumber("");
      setSupplierId("");
      setPaymentMethod("TUNAI");
      setDueDate("");
      setDraft([{ skuCode: "", quantity: "1", unitCost: "" }]);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pembelian gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const cancelPurchase = async (purchase: Purchase) => {
    if (!window.confirm("Batalkan pembelian ini? Stok hanya dapat dikembalikan jika masih mencukupi.")) return;
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/purchases/${encodeURIComponent(purchase.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "CANCELLED" }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Pembatalan gagal.");
      setMessage("Pembelian dibatalkan dan koreksi stok/keuangan dicatat.");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pembatalan gagal.");
    }
  };

  return (
    <section className="tw-main" style={{ padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>

      {(error || message) && <div role="status" style={{ padding: 12, borderRadius: 8, background: error ? "#FEF2F2" : "#ECFDF5", color: error ? "#991B1B" : "#065F46", border: `1px solid ${error ? "#FECACA" : "#A7F3D0"}` }}>{error || message}</div>}

      <form onSubmit={submit} className="tw-card" style={{ padding: 16, background: "#fff", border: "1px solid #CBD5E1", borderRadius: 10, display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: "1rem", color: "#0F172A", fontWeight: 700 }}>INPUT PEMBELIAN</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.82rem", color: "#334155" }}>Nomor invoice (opsional)
            <input value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} placeholder="Otomatis jika dikosongkan" style={{ padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.82rem", color: "#334155" }}>Supplier
            <select value={supplierId} onChange={e => setSupplierId(e.target.value)} style={{ padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A", background: "#fff" }}>
              <option value="">Pilih supplier (opsional)</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        {supplierId && supplierLinksLoaded && linkedSkuCodes.length === 0 && <p style={{ margin: 0, color: "#B45309", fontSize: "0.82rem" }}>Supplier ini belum dihubungkan dengan SKU. Atur hubungan barang melalui modul Supplier sebelum mencatat pembelian untuk supplier ini.</p>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.82rem", color: "#334155" }}>Cara pembayaran supplier
            <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as "TUNAI" | "TEMPO")} style={{ padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, background: "#fff", color: "#0F172A" }}>
              <option value="TUNAI">Tunai / langsung lunas</option><option value="TEMPO">Tempo / hutang supplier</option>
            </select>
          </label>
          {paymentMethod === "TEMPO" && <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.82rem", color: "#334155" }}>Tanggal jatuh tempo
            <input type="date" required value={dueDate} onChange={e => setDueDate(e.target.value)} style={{ padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} />
          </label>}
        </div>
        {paymentMethod === "TEMPO" && <p style={{ margin: 0, color: "#92400E", fontSize: "0.8rem" }}>Pembelian dicatat sebagai hutang supplier. Saldo hutang akan berkurang setiap kali pembayaran dicatat.</p>}
        {cameraScanIndex !== null && (
          <div style={{ padding: 12, border: "1px solid #BAE6FD", borderRadius: 9, background: "#F0F9FF" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <p style={{ margin: 0, color: "#075985", fontSize: "0.8rem" }}>Arahkan kamera perangkat ke barcode SKU. Izinkan akses kamera saat diminta; HTTPS atau localhost diperlukan.</p>
              <button type="button" onClick={() => setCameraScanIndex(null)} style={{ padding: "6px 9px", border: "1px solid #CBD5E1", borderRadius: 6, background: "#fff", color: "#334155" }}>Tutup</button>
            </div>
            <div id={`purchase-barcode-reader-${cameraScanIndex}`} style={{ width: "100%", maxWidth: 480, margin: "0 auto" }} />
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650, fontSize: "0.82rem" }}>
            <thead><tr style={{ background: "#F8FAFC", color: "#334155" }}>
              {["SKU / Produk", "Jumlah masuk", "Harga modal per unit", "Subtotal", ""].map(h => <th key={h} style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #E2E8F0" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {draft.map((item, index) => {
                const product = products.find(p => p.skuCode === item.skuCode);
                const cost = item.unitCost.trim() === "" ? Number(product?.buyPrice ?? 0) : Number(item.unitCost);
                const subtotal = (Number(item.quantity) || 0) * (Number.isFinite(cost) ? cost : 0);
                return <tr key={index}>
                  <td style={{ padding: 8, borderBottom: "1px solid #F1F5F9", minWidth: 250 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <select required value={item.skuCode} onChange={e => updateItem(index, { skuCode: e.target.value, unitCost: "" })} style={{ width: "100%", padding: 9, border: "1px solid #CBD5E1", borderRadius: 6, background: "#fff", color: "#0F172A" }}>
                        <option value="">{supplierId && supplierLinksLoaded && linkedSkuCodes.length === 0 ? "Supplier belum memiliki barang terhubung" : "Pilih SKU terdaftar"}</option>
                        {availableProducts.map(p => <option key={p.skuCode} value={p.skuCode}>{p.skuCode} — {p.name} (stok: {p.stock} {p.unit})</option>)}
                      </select>
                      <button type="button" onClick={() => setCameraScanIndex(index)} style={{ padding: "7px 9px", border: "1px solid #0284C7", borderRadius: 6, background: "#F0F9FF", color: "#0369A1", fontSize: "0.76rem", fontWeight: 700 }}>Scan Barcode dengan Kamera</button>
                    </div>
                  </td>
                  <td style={{ padding: 8, borderBottom: "1px solid #F1F5F9" }}><input required type="number" min="0.0001" step="any" value={item.quantity} onChange={e => updateItem(index, { quantity: e.target.value })} style={{ width: 110, padding: 9, border: "1px solid #CBD5E1", borderRadius: 6, color: "#0F172A" }} /></td>
                  <td style={{ padding: 8, borderBottom: "1px solid #F1F5F9" }}><input type="number" min="0" step="any" placeholder={product ? String(product.buyPrice) : "Harga modal"} value={item.unitCost} onChange={e => updateItem(index, { unitCost: e.target.value })} style={{ width: 150, padding: 9, border: "1px solid #CBD5E1", borderRadius: 6, color: "#0F172A" }} /></td>
                  <td style={{ padding: 8, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap", fontWeight: 600 }}>{money(subtotal)}</td>
                  <td style={{ padding: 8, borderBottom: "1px solid #F1F5F9" }}><button type="button" disabled={draft.length === 1} onClick={() => setDraft(current => current.filter((_, i) => i !== index))} style={{ padding: "7px 10px", border: "1px solid #FECACA", borderRadius: 6, background: "#FEF2F2", color: "#991B1B" }}>Hapus</button></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <button type="button" onClick={() => setDraft(current => [...current, { skuCode: "", quantity: "1", unitCost: "" }])} style={{ padding: "9px 12px", border: "1px solid #CBD5E1", borderRadius: 7, background: "#F8FAFC", color: "#0F172A", fontWeight: 600 }}>+ Tambah SKU</button>
          <div style={{ textAlign: "right" }}><div style={{ color: "#64748B", fontSize: "0.78rem" }}>Estimasi total pembelian</div><strong style={{ color: "#0F172A", fontSize: "1.1rem" }}>{money(total)}</strong></div>
        </div>
        <button type="submit" disabled={saving || loading || products.length === 0 || (Boolean(supplierId) && (!supplierLinksLoaded || linkedSkuCodes.length === 0))} style={{ padding: 12, border: 0, borderRadius: 8, background: saving || loading || products.length === 0 || (Boolean(supplierId) && (!supplierLinksLoaded || linkedSkuCodes.length === 0)) ? "#94A3B8" : "#059669", color: "#fff", fontWeight: 700, cursor: saving ? "wait" : "pointer" }}>{saving ? "Menyimpan..." : "Simpan Pembelian & Tambah Stok"}</button>
      </form>

      <section className="tw-card" style={{ padding: 16, background: "#fff", border: "1px solid #CBD5E1", borderRadius: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1rem", color: "#0F172A", fontWeight: 700 }}>RIWAYAT PEMBELIAN</h2>
          <button type="button" onClick={() => void loadData()} style={{ padding: "7px 11px", border: "1px solid #CBD5E1", borderRadius: 6, background: "#fff", color: "#334155" }}>Muat ulang</button>
        </div>
        {loading ? <p style={{ color: "#64748B" }}>Memuat data...</p> : purchases.length === 0 ? <p style={{ color: "#64748B" }}>Belum ada transaksi pembelian.</p> : (
          <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620, fontSize: "0.82rem" }}>
            <thead><tr style={{ background: "#F8FAFC" }}>{["Invoice", "Tanggal", "Supplier", "Item", "Total", "Terbayar", "Sisa Hutang", "Jatuh Tempo", "Status", "Aksi"].map(h => <th key={h} style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #E2E8F0" }}>{h}</th>)}</tr></thead>
            <tbody>{purchases.map(p => {
              const status = String(p.status || "").toUpperCase();
              const cancelled = status === "CANCELLED" || status === "DIBATALKAN";
              return <tr key={p.id}>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9" }}>{p.invoice_number || p.invoiceNumber || p.id}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap" }}>{p.created_at ? new Date(p.created_at).toLocaleString("id-ID") : "-"}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9" }}>{p.supplier?.name || "-"}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9" }}>{Array.isArray(p.items) ? p.items.length : 0}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap" }}>{money(Number(p.total || 0))}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap" }}>{money(Number(p.paid_amount ?? p.total ?? 0))}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap", color: Number(p.remaining_amount || 0) > 0 ? "#B45309" : "#059669", fontWeight: 700 }}>{money(Number(p.remaining_amount || 0))}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9", whiteSpace: "nowrap" }}>{p.due_date ? new Date(p.due_date + "T00:00:00").toLocaleDateString("id-ID") : "-"}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9" }}>{cancelled ? "Dibatalkan" : Number(p.remaining_amount || 0) > 0 ? "Hutang / Belum Lunas" : "Lunas"}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #F1F5F9" }}>
                  {!cancelled && Number(p.remaining_amount || 0) > 0 && <button type="button" onClick={() => {
                    const raw = window.prompt("Nominal pembayaran supplier. Sisa hutang: " + money(Number(p.remaining_amount)));
                    if (raw === null) return;
                    const amount = Number(raw);
                    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(p.remaining_amount)) { setError("Nominal pembayaran harus lebih dari 0 dan tidak melebihi sisa hutang."); return; }
                    void fetch("/api/purchases/" + encodeURIComponent(p.id) + "/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount, paymentMethod: "TUNAI" }) })
                      .then(async response => { const result = await response.json(); if (!response.ok || !result.success) throw new Error(result.error || "Pembayaran gagal."); setMessage("Pembayaran supplier berhasil dicatat."); await loadData(); })
                      .catch(error => setError(error instanceof Error ? error.message : "Pembayaran gagal."));
                  }} style={{ padding: "6px 9px", border: 0, borderRadius: 6, background: "#059669", color: "#fff" }}>Catat Pembayaran</button>}
                  {!cancelled && <button type="button" onClick={() => void cancelPurchase(p)} style={{ marginLeft: 5, padding: "6px 9px", border: "1px solid #FECACA", borderRadius: 6, background: "#FEF2F2", color: "#991B1B" }}>Batalkan</button>}
                </td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </section>
    </section>
  );
}
