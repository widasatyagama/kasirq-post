"use client";

import { useState, useEffect } from "react";

export default function KeuanganPage() {
  const [salesHistory, setSalesHistory] = useState<any[]>([]);
  const [financesHistory, setFinancesHistory] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [physicalCash, setPhysicalCash] = useState("");
  const [closeBooks, setCloseBooks] = useState<any[]>([]);
  const [closeBookBusy, setCloseBookBusy] = useState(false);
  const [closeBookMessage, setCloseBookMessage] = useState("");

  const loadCloseBooks = async () => {
    try {
      const response = await fetch("/api/close-book", { cache: "no-store" });
      const result = await response.json();
      if (response.ok && result.success) setCloseBooks(result.data || []);
    } catch (error) {
      console.error("Gagal memuat riwayat tutup buku", error);
    }
  };

  const submitCloseBook = async () => {
    const amount = Number(physicalCash);
    if (!physicalCash.trim() || !Number.isFinite(amount) || amount < 0) {
      setCloseBookMessage("Masukkan nominal kas fisik yang valid.");
      return;
    }
    if (!window.confirm("Tutup periode operasional sekarang? Pastikan seluruh transaksi sudah diperiksa.")) return;
    setCloseBookBusy(true);
    setCloseBookMessage("");
    try {
      const response = await fetch("/api/close-book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ physicalCash: amount, closedBy: "Pemilik" }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Tutup buku gagal disimpan.");
      setPhysicalCash("");
      setCloseBookMessage("Tutup buku berhasil disimpan. Rekap periode sudah tersimpan di database.");
      await Promise.all([loadCloseBooks(), loadFinancialData()]);
    } catch (error) {
      setCloseBookMessage(error instanceof Error ? error.message : "Tutup buku gagal disimpan.");
    } finally {
      setCloseBookBusy(false);
    }
  };

  const loadFinancialData = async () => {
    try {
      const [dashboardResponse, financeResponse, productsResponse] = await Promise.all([
        fetch("/api/dashboard", { cache: "no-store" }),
        fetch("/api/finance", { cache: "no-store" }),
        fetch("/api/products?includeArchived=true", { cache: "no-store" }),
      ]);
      const dashboard = await dashboardResponse.json();
      const finance = await financeResponse.json();
      const products = await productsResponse.json();
      if (!dashboardResponse.ok || !dashboard.success || !financeResponse.ok || !finance.success || !productsResponse.ok || !products.success) {
        throw new Error("Gagal memuat data keuangan.");
      }
      const data = dashboard.data;
      setSalesHistory(data.sales || []);
      setProductsList(products.data || []);
      setFinancesHistory(finance.data || []);
      localStorage.setItem("tw_sales_history", JSON.stringify(data.sales || []));
      localStorage.setItem("tw_products", JSON.stringify(products.data || []));
      localStorage.setItem("tw_purchase_history", JSON.stringify(finance.data || []));
    } catch {
      setSalesHistory(JSON.parse(localStorage.getItem("tw_sales_history") || "[]"));
      setFinancesHistory(JSON.parse(localStorage.getItem("tw_purchase_history") || "[]"));
      setProductsList(JSON.parse(localStorage.getItem("tw_products") || "[]"));
    }
  };

  useEffect(() => {
    void loadFinancialData();
    void loadCloseBooks();
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleStorageChange = () => void loadFinancialData();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const nonCancelledSales = salesHistory.filter((sale) => !["cancelled", "dibatalkan"].includes(String(sale.status ?? "").trim().toLowerCase()));
  // Cash flow is sourced from the finance ledger so recorded receipts are included exactly once.
  const pemasukanKas = financesHistory
    .filter((finance) => ["masuk", "pemasukan"].includes(String(finance.type ?? "").trim().toLowerCase()))
    .sort((a, b) => new Date(b.date ?? b.created_at ?? 0).getTime() - new Date(a.date ?? a.created_at ?? 0).getTime());
  const totalKasMasukKeseluruhan = pemasukanKas.reduce((sum, finance) => sum + Math.max(0, Number(finance.amount ?? 0)), 0);

  // Total inventory capital is current stock multiplied by each product buy price.
  const totalModalKeseluruhan = productsList.reduce((sum: number, product: any) => {
    const stock = Math.max(0, Number(product.stock ?? 0));
    const buyPrice = Math.max(0, Number(product.buyPrice ?? product.buyprice ?? product.costPrice ?? 0));
    return sum + stock * buyPrice;
  }, 0);

  // Cost of goods sold uses the buy-price snapshot stored with each sale item.
  const productCostBySku = new Map(productsList.map((product: any) => [product.id ?? product.skuCode, Number(product.buyPrice ?? product.buyprice ?? 0)]));
  const totalHpp = nonCancelledSales.reduce((sum, sale) => {
    const items = Array.isArray(sale.items) ? sale.items : [];
    return sum + items.reduce((itemSum: number, item: any) => {
      const quantity = Number(item.qty ?? item.quantity ?? 0);
      const unitCost = Number(item.buyPrice ?? productCostBySku.get(item.skuCode ?? item.productId) ?? 0);
      return itemSum + quantity * unitCost;
    }, 0);
  }, 0);

  const totalPengeluaranOperasional = financesHistory
    .filter((finance) => {
      const type = String(finance.type ?? "").toLowerCase();
      const category = String(finance.category ?? "").toLowerCase();
      return (type === "keluar" || type === "pengeluaran") && category !== "pembelian" && category !== "pembatalan penjualan" && category !== "pembayaran hutang supplier" && category !== "pengembalian pembelian";
    })
    .reduce((sum, finance) => sum + Number(finance.amount ?? 0), 0);

  const estimatedProfit = nonCancelledSales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0) - totalHpp - totalPengeluaranOperasional;

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      <div className="tw-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
        
        {/* KARTU RINGKASAN KEUANGAN */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #059669", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Kas Masuk (Lunas &amp; Pelunasan)</span>
            <strong style={{ fontSize: "1.3rem", color: "#059669", fontWeight: "700" }}>Rp {totalKasMasukKeseluruhan.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Seluruh penerimaan yang tercatat pada buku kas.</span>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #D97706", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Modal Produk</span>
            <strong style={{ fontSize: "1.3rem", color: "#D97706", fontWeight: "700" }}>Rp {totalModalKeseluruhan.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Akumulasi (Harga Beli × Qty)</span>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #0284C7", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Estimasi Laba Operasional</span>
            <strong style={{ fontSize: "1.3rem", color: "#0284C7", fontWeight: "700" }}>Rp {estimatedProfit.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Penjualan dikurangi HPP dan pengeluaran operasional</span>
          </div>

        </div>

        {/* TABEL DETAIL ARUS KEUANGAN */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>RINCIAN ARUS PEMASUKAN KAS</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <h4 style={{ fontSize: "0.88rem", color: "#059669", margin: 0, fontWeight: "600" }}>Pemasukan Kas Masuk ({pemasukanKas.length})</h4>
            <div style={{ maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
              {pemasukanKas.length === 0 ? (
                <span style={{ fontSize: "0.82rem", color: "#64748B", fontWeight: "500" }}>Belum ada pencatatan kas masuk.</span>
              ) : (
                pemasukanKas.slice(0, 15).map((finance, idx) => (
                  <div key={finance.id ?? "masuk-" + idx} style={{ padding: "10px", background: "#F8FAFC", borderRadius: "8px", border: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ fontSize: "0.8rem", color: "#0F172A", display: "block", fontWeight: "600" }}>{finance.description || finance.category || "Pemasukan"}</strong>
                      <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: "500" }}>{finance.date ? new Date(finance.date).toLocaleString("id-ID") : "-"}</span>
                    </div>
                    <span style={{ fontSize: "0.85rem", fontWeight: "600", color: "#059669", whiteSpace: "nowrap" }}>+Rp {Number(finance.amount ?? 0).toLocaleString("id-ID")}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* CLOSE BOOK MANUAL: uses existing finance ledger and preserves the current finance summary. */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "12px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>TUTUP BUKU MANUAL</h3>
          <p style={{ margin: 0, color: "#64748B", fontSize: "0.82rem" }}>Periksa transaksi dan saldo kas terlebih dahulu. Tutup buku menyimpan rekap periode aktif tanpa menghapus riwayat transaksi.</p>
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "360px", color: "#334155", fontSize: "0.82rem", fontWeight: 600 }}>
            Kas fisik akhir (Rp)
            <input type="number" min="0" step="1" value={physicalCash} onChange={(event) => setPhysicalCash(event.target.value)} placeholder="Masukkan hasil hitung kas fisik" style={{ width: "100%", boxSizing: "border-box", border: "1px solid #CBD5E1", borderRadius: "8px", padding: "10px 12px", color: "#0F172A" }} />
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <button type="button" onClick={submitCloseBook} disabled={closeBookBusy || !isOnline} style={{ border: 0, borderRadius: "8px", padding: "10px 16px", background: closeBookBusy || !isOnline ? "#94A3B8" : "#0B63CE", color: "#FFFFFF", fontWeight: 650, cursor: closeBookBusy || !isOnline ? "not-allowed" : "pointer" }}>{closeBookBusy ? "MENYIMPAN..." : "TUTUP BUKU SEKARANG"}</button>
            {!isOnline && <span style={{ color: "#B45309", fontSize: "0.78rem" }}>Koneksi offline. Tutup buku membutuhkan koneksi database.</span>}
          </div>
          {closeBookMessage && <p role="status" style={{ margin: 0, color: closeBookMessage.toLowerCase().includes("berhasil") ? "#047857" : "#B91C1C", fontSize: "0.82rem" }}>{closeBookMessage}</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
            <h4 style={{ margin: 0, color: "#334155", fontSize: "0.86rem", fontWeight: 650 }}>RIWAYAT TUTUP BUKU</h4>
            {closeBooks.length === 0 ? <span style={{ color: "#64748B", fontSize: "0.8rem" }}>Belum ada periode yang ditutup.</span> : closeBooks.map((book) => (
              <div key={book.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "10px", border: "1px solid #E2E8F0", borderRadius: "8px", background: "#F8FAFC" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <strong style={{ color: "#0F172A", fontSize: "0.82rem" }}>{new Date(book.period_start).toLocaleString("id-ID")} – {new Date(book.period_end).toLocaleString("id-ID")}</strong>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Ditutup {new Date(book.closed_at).toLocaleString("id-ID")}</span>
                </div>
                <div style={{ textAlign: "right" }}>
                  <strong style={{ color: "#0B63CE", fontSize: "0.84rem" }}>Kas sistem Rp {Number(book.system_cash ?? 0).toLocaleString("id-ID")}</strong>
                  <div style={{ color: Number(book.cash_difference ?? 0) === 0 ? "#047857" : "#B45309", fontSize: "0.75rem" }}>Selisih Rp {Number(book.cash_difference ?? 0).toLocaleString("id-ID")}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}