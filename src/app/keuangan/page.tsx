"use client";

import { useState, useEffect } from "react";

export default function KeuanganPage() {
  const [salesHistory, setSalesHistory] = useState<any[]>([]);
  const [financesHistory, setFinancesHistory] = useState<any[]>([]);
  const [debtsHistory, setDebtsHistory] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [isOnline, setIsOnline] = useState(true);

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
      setDebtsHistory(data.debts || []);
      setProductsList(products.data || []);
      setFinancesHistory(finance.data || []);
      localStorage.setItem("tw_sales_history", JSON.stringify(data.sales || []));
      localStorage.setItem("kasirq_piutang", JSON.stringify(data.debts || []));
      localStorage.setItem("tw_products", JSON.stringify(products.data || []));
      localStorage.setItem("tw_purchase_history", JSON.stringify(finance.data || []));
    } catch {
      setSalesHistory(JSON.parse(localStorage.getItem("tw_sales_history") || "[]"));
      setFinancesHistory(JSON.parse(localStorage.getItem("tw_purchase_history") || "[]"));
      setDebtsHistory(JSON.parse(localStorage.getItem("kasirq_piutang") || "[]"));
      setProductsList(JSON.parse(localStorage.getItem("tw_products") || "[]"));
    }
  };

  useEffect(() => {
    void loadFinancialData();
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
  const debtByInvoice = new Map(debtsHistory.map((debt: any) => [debt.trxid ?? debt.trxId, debt]));

  // Current inventory value is an asset balance, not a historical expense.
  const totalModalKeseluruhan = productsList.reduce((sum, product) => {
    return sum + Number(product.buyPrice ?? product.buyprice ?? 0) * Number(product.stock ?? 0);
  }, 0);

  const isDebtSale = (sale: any) => {
    const status = String(sale.status ?? "").toLowerCase();
    return status.includes("bon") || status.includes("piutang") || status.includes("unpaid");
  };
  const debtRemaining = (sale: any) => {
    const debt: any = debtByInvoice.get(sale.id);
    if (!debt) return Math.max(0, Number(sale.total ?? 0) - Number(sale.pay ?? 0));
    return Math.max(0, Number(debt.remainingamount ?? debt.remainingAmount ?? 0));
  };
  const debtPaid = (sale: any) => {
    const debt: any = debtByInvoice.get(sale.id);
    return Math.max(0, Number(debt?.paidamount ?? debt?.paidAmount ?? sale.pay ?? 0));
  };

  const penjualanLunas = nonCancelledSales.filter((sale) => {
    if (!isDebtSale(sale)) return true;
    return debtRemaining(sale) <= 0;
  });
  const penjualanBonAktif = nonCancelledSales
    .filter((sale) => isDebtSale(sale) && debtRemaining(sale) > 0)
    .map((sale) => ({ ...sale, outstandingAmount: debtRemaining(sale), collectedAmount: debtPaid(sale) }));

  // Cash received includes initial partial payments and later installments, even while a debt is still open.
  const totalKasMasukKeseluruhan = nonCancelledSales.reduce((sum, sale) => {
    return sum + (isDebtSale(sale) ? debtPaid(sale) : Number(sale.total ?? 0));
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
      return (type === "keluar" || type === "pengeluaran") && category !== "pembelian" && category !== "pembatalan penjualan";
    })
    .reduce((sum, finance) => sum + Number(finance.amount ?? 0), 0);

  const totalPiutangBelumBayar = debtsHistory
    .filter((debt: any) => debt.status !== "Dibatalkan")
    .reduce((sum, debt: any) => sum + Math.max(0, Number(debt.remainingamount ?? debt.remainingAmount ?? 0)), 0);
  const estimatedProfit = nonCancelledSales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0) - totalHpp - totalPengeluaranOperasional;

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>LAPORAN KEUANGAN</strong>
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

      <div className="tw-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
        
        {/* KARTU RINGKASAN KEUANGAN */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #059669", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Kas Masuk (Lunas &amp; Pelunasan)</span>
            <strong style={{ fontSize: "1.3rem", color: "#059669", fontWeight: "700" }}>Rp {totalKasMasukKeseluruhan.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Tunai, Transfer, &amp; Bon Terbayar</span>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #DC2626", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Piutang / Bon Belum Lunas</span>
            <strong style={{ fontSize: "1.3rem", color: "#DC2626", fontWeight: "700" }}>Rp {totalPiutangBelumBayar.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Belum masuk kas masuk (Piutang aktif)</span>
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
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Rincian Arus Pemasukan Kas &amp; Piutang Bon</h3>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
            
            {/* Kolom Pemasukan Kas Lunas / Terbayar */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <h4 style={{ fontSize: "0.88rem", color: "#059669", margin: 0, fontWeight: "600" }}>Pemasukan Kas Masuk ({penjualanLunas.length})</h4>
              <div style={{ maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
                {penjualanLunas.length === 0 ? (
                  <span style={{ fontSize: "0.82rem", color: "#64748B", fontWeight: "500" }}>Belum ada data pemasukan kas lunas.</span>
                ) : (
                  penjualanLunas.slice(0, 15).map((s, idx) => {
                    const statusText = (s.status || "").toLowerCase();
                    const isBonPaid = statusText.includes("bon") || statusText.includes("piutang");
                    return (
                      <div key={`lunas-${idx}`} style={{ padding: "10px", background: "#F8FAFC", borderRadius: "8px", border: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <strong style={{ fontSize: "0.8rem", color: "#0F172A", display: "block", fontWeight: "600" }}>
                            {s.id} {isBonPaid ? "(Bon Terbayar/Lunas)" : "(Tunai/Transfer)"}
                          </strong>
                          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: "500" }}>{s.date ? new Date(s.date).toLocaleString("id-ID") : "-"}</span>
                        </div>
                        <span style={{ fontSize: "0.85rem", fontWeight: "600", color: "#059669" }}>+Rp {Number(s.outstandingAmount ?? s.total ?? 0).toLocaleString("id-ID")}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Kolom Bon / Piutang Aktif */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <h4 style={{ fontSize: "0.88rem", color: "#DC2626", margin: 0, fontWeight: "600" }}>Bon / Piutang Belum Lunas ({penjualanBonAktif.length})</h4>
              <div style={{ maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
                {penjualanBonAktif.length === 0 ? (
                  <span style={{ fontSize: "0.82rem", color: "#64748B", fontWeight: "500" }}>Tidak ada piutang bon aktif saat ini.</span>
                ) : (
                  penjualanBonAktif.slice(0, 15).map((s, idx) => (
                    <div key={`bon-${idx}`} style={{ padding: "10px", background: "#FEF2F2", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #FCA5A5" }}>
                      <div>
                        <strong style={{ fontSize: "0.8rem", color: "#991B1B", display: "block", fontWeight: "600" }}>{s.id} (Bon - {s.customerName || "Pelanggan"})</strong>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: "500" }}>{s.date ? new Date(s.date).toLocaleString("id-ID") : "-"}</span>
                      </div>
                      <span style={{ fontSize: "0.85rem", fontWeight: "600", color: "#DC2626" }}>Rp {(s.total || 0).toLocaleString("id-ID")}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}