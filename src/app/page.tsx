"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

export default function DashboardPage() {
  const [storeName, setStoreName] = useState("Toko Wiwid");
  const [stats, setStats] = useState({
    totalProducts: 0,
    totalSales: 0,
    totalRevenue: 0,
    totalProfit: 0,
    totalDebts: 0,
  });
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [recentSales, setRecentSales] = useState<any[]>([]);
  const [dataWarnings, setDataWarnings] = useState<string[]>([]);

  const loadDashboardData = async () => {
    const savedStore = localStorage.getItem("tw_store_name");
    if (savedStore) setStoreName(savedStore);
    let products: any[] = [];
    let rawSales: any[] = [];
    let debts: any[] = [];
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Data dashboard belum dapat dimuat dari database.");
      }
      products = result.data.products || [];
      rawSales = result.data.sales || [];
      debts = result.data.debts || [];
      setDataWarnings(Object.values(result.errors || {}).filter((message): message is string => typeof message === "string"));
      // Cache is retained only as a convenience for other screens. It is never
      // used as a fallback for dashboard totals because it may be stale.
      localStorage.setItem("tw_products", JSON.stringify(products));
      localStorage.setItem("tw_sales_history", JSON.stringify(rawSales));
      localStorage.setItem("kasirq_piutang", JSON.stringify(debts));
    } catch (error) {
      console.error("Dashboard data unavailable:", error);
      setDataWarnings([error instanceof Error ? error.message : "Data dashboard tidak tersedia dari database."]);
      setStats({ totalProducts: 0, totalSales: 0, totalRevenue: 0, totalProfit: 0, totalDebts: 0 });
      setLowStockItems([]);
      setRecentSales([]);
      return;
    }

    const sales = rawSales.map((s: any) => {
      const statusText = String(s.status || "").toLowerCase();
      const isCancelled = statusText === "cancelled" || statusText === "dibatalkan";
      const isBon = statusText.includes("bon") || statusText.includes("piutang") || statusText.includes("unpaid");
      const isTransfer = statusText.includes("transfer");
      const matchingDebt = debts.find((d: any) => d.trxid === s.id || d.trxId === s.id);
      const isDebtPaidOff = matchingDebt && (matchingDebt.status === "Terbayar" || matchingDebt.status === "Lunas" || Number(matchingDebt.remainingamount ?? matchingDebt.remainingAmount ?? 0) <= 0);
      const resolvedMethod = isCancelled ? "Dibatalkan" : isBon ? (isDebtPaidOff ? "Terbayar" : "Bon") : isTransfer ? "Transfer" : "Tunai";
      return { ...s, paymentMethod: resolvedMethod };
    });

    let totalRev = 0;
    let totalProf = 0;
    sales.filter((s: any) => s.status !== "CANCELLED").forEach((s: any) => {
      totalRev += Number(s.total ?? 0);
      if (Array.isArray(s.items)) s.items.forEach((it: any) => {
        totalProf += (Number(it.sellPrice ?? it.price ?? 0) - Number(it.buyPrice ?? 0)) * Number(it.qty ?? it.quantity ?? 0);
      });
    });
    const activeDebts = debts.filter((d: any) => {
      const status = String(d.status || "").toLowerCase();
      const remaining = Number(d.remainingamount ?? d.remainingAmount ?? d.amount ?? 0);
      return status !== "lunas" && status !== "terbayar" && remaining > 0;
    }).reduce((sum: number, d: any) => sum + Number(d.remainingamount ?? d.remainingAmount ?? d.amount ?? 0), 0);
    setStats({
      totalProducts: products.length,
      totalSales: sales.filter((s: any) => s.status !== "CANCELLED").length,
      totalRevenue: totalRev,
      totalProfit: totalProf,
      totalDebts: activeDebts,
    });
    setLowStockItems(products.filter((p: any) => Number(p.stock || 0) <= 5));
    setRecentSales(sales.slice(0, 5));
  };

  useEffect(() => {
    loadDashboardData();
    const handleStorageChange = () => loadDashboardData();
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* RUNNING TEXT ATAS */}
      <div 
        style={{
          background: "linear-gradient(135deg, #090D16 0%, #1E293B 50%, #020617 100%)",
          color: "#FFFFFF",
          padding: "14px 0",
          overflow: "hidden",
          whiteSpace: "nowrap",
          position: "relative",
          boxShadow: "0 4px 20px rgba(0, 0, 0, 0.5)",
          borderBottom: "2px solid #334155"
        }}
      >
        <div 
          style={{
            display: "inline-block",
            animation: "marqueeLoop 28s linear infinite",
            fontWeight: "500",
            fontSize: "0.9rem",
            letterSpacing: "1px",
            textTransform: "uppercase",
            opacity: 0.9
          }}
        >
          <span>✨ SELAMAT DATANG DI {storeName.toUpperCase()} — MANAJEMEN RETAIL &amp; KASIR DIGITAL TERINTEGRASI ✨ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 🚀 KELOLA STOK, OMSET, PROFIT, DAN PIUTANG PELANGGAN SECARA REAL-TIME 🚀 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 💼 SIAP MELAYANI TRANSAKSI PENJUALAN HARIAN LINTAS PERANGKAT 💼</span>
        </div>

        <style jsx>{`
          @keyframes marqueeLoop {
            0% { transform: translateX(100%); }
            100% { transform: translateX(-100%); }
          }
        `}</style>
      </div>

      {/* TOPBAR */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>DASHBOARD INTERAKTIF</strong>
          </div>
        </div>
      </header>

      <div className="tw-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
        {dataWarnings.length > 0 && (
          <div role="status" style={{ padding: "12px 16px", border: "1px solid #F59E0B", borderRadius: "8px", background: "#FFFBEB", color: "#92400E", fontSize: "0.85rem" }}>
            <strong>Data belum lengkap dari database:</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: "20px" }}>
              {dataWarnings.map((warning, index) => <li key={index}>{warning}</li>)}
            </ul>
            Angka pada modul yang gagal dimuat tidak ditampilkan dari cache lama.
          </div>
        )}
        
        {/* KARTU STATISTIK UTAMA (DISELARASKAN DENGAN GAYA POS KASIR) */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          
          <div style={{ backgroundColor: "#0D9488", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", boxShadow: "0 4px 10px rgba(0, 0, 0, 0.05)", color: "#FFFFFF" }}>
            <span style={{ fontSize: "0.78rem", fontWeight: "600", opacity: 0.95, textTransform: "uppercase" }}>Total Omset Penjualan</span>
            <strong style={{ fontSize: "1.35rem", fontWeight: "700" }}>Rp {stats.totalRevenue.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", fontWeight: "500", opacity: 0.9 }}>Dari {stats.totalSales} nota transaksi</span>
          </div>

          <div style={{ backgroundColor: "#0284C7", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", boxShadow: "0 4px 10px rgba(0, 0, 0, 0.05)", color: "#FFFFFF" }}>
            <span style={{ fontSize: "0.78rem", fontWeight: "600", opacity: 0.95, textTransform: "uppercase" }}>Estimasi Keuntungan (Profit)</span>
            <strong style={{ fontSize: "1.35rem", fontWeight: "700" }}>Rp {stats.totalProfit.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", fontWeight: "500", opacity: 0.9 }}>Akumulasi margin jual - modal</span>
          </div>

          <div style={{ backgroundColor: "#D97706", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", boxShadow: "0 4px 10px rgba(0, 0, 0, 0.05)", color: "#FFFFFF" }}>
            <span style={{ fontSize: "0.78rem", fontWeight: "600", opacity: 0.95, textTransform: "uppercase" }}>Total Piutang / Bon Aktif</span>
            <strong style={{ fontSize: "1.35rem", fontWeight: "700" }}>Rp {stats.totalDebts.toLocaleString("id-ID")}</strong>
            <Link href="/piutang" style={{ fontSize: "0.75rem", color: "#FEF3C7", textDecoration: "underline", fontWeight: "600" }}>Kelola &amp; Lunasi Bon →</Link>
          </div>

          <div style={{ backgroundColor: "#7C3AED", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", boxShadow: "0 4px 10px rgba(0, 0, 0, 0.05)", color: "#FFFFFF" }}>
            <span style={{ fontSize: "0.78rem", fontWeight: "600", opacity: 0.95, textTransform: "uppercase" }}>Total Katalog Produk</span>
            <strong style={{ fontSize: "1.35rem", fontWeight: "700" }}>{stats.totalProducts} Item</strong>
            <span style={{ fontSize: "0.75rem", fontWeight: "500", opacity: 0.9 }}>{lowStockItems.length} item stok menipis</span>
          </div>

        </div>

        {/* SECTION PERINGATAN LOW STOCK & TRANSAKSI TERAKHIR */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
          
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem", color: lowStockItems.length > 0 ? "#DC2626" : "#059669", fontWeight: "600" }}>
                ⚠️ Peringatan Stok Menipis ({lowStockItems.length})
              </h3>
            </div>

            <div style={{ overflowX: "auto", maxHeight: "280px", overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                    <th style={{ padding: "10px", fontWeight: "600" }}>Kode SKU</th>
                    <th style={{ padding: "10px", fontWeight: "600" }}>Nama Barang</th>
                    <th style={{ padding: "10px", textAlign: "right", fontWeight: "600" }}>Sisa Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ padding: "20px", textAlign: "center", color: "#64748B", fontWeight: "500" }}>
                        ✓ Aman! Semua stok produk berada di atas batas minimum.
                      </td>
                    </tr>
                  ) : (
                    lowStockItems.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={{ padding: "10px", color: "#0284C7", fontWeight: "500" }}>{item.skuCode}</td>
                        <td style={{ padding: "10px", color: "#0F172A", fontWeight: "500" }}>{item.name}</td>
                        <td style={{ padding: "10px", textAlign: "right", color: "#DC2626", fontWeight: "600" }}>{item.stock} {item.unit || "pcs"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#0F172A", fontWeight: "600" }}>Aktivitas Penjualan Terakhir</h3>

            <div style={{ overflowX: "auto", maxHeight: "280px", overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                    <th style={{ padding: "10px", fontWeight: "600" }}>ID Trx / Waktu</th>
                    <th style={{ padding: "10px", fontWeight: "600" }}>Status Pembayaran</th>
                    <th style={{ padding: "10px", textAlign: "right", fontWeight: "600" }}>Total (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ padding: "20px", textAlign: "center", color: "#64748B", fontWeight: "500" }}>
                        Belum ada riwayat transaksi penjualan kasir.
                      </td>
                    </tr>
                  ) : (
                    recentSales.map((sale, idx) => {
                      const method = sale.paymentMethod;
                      const isBon = method === "Bon";
                      const isTerbayar = method === "Terbayar";
                      const isTransfer = method === "Transfer";
                      
                      return (
                        <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "10px" }}>
                            <strong style={{ color: "#0284C7", display: "block", fontWeight: "600" }}>{sale.id}</strong>
                            <small style={{ color: "#64748B", fontSize: "0.75rem", fontWeight: "500" }}>{sale.date ? new Date(sale.date).toLocaleString("id-ID") : "-"}</small>
                          </td>
                          <td style={{ padding: "10px" }}>
                            <span style={{ 
                              padding: "3px 8px", 
                              borderRadius: "6px", 
                              background: isBon ? "#FEE2E2" : isTerbayar ? "#D1FAE5" : isTransfer ? "#E0F2FE" : "#D1FAE5", 
                              color: isBon ? "#991B1B" : isTerbayar ? "#065F46" : isTransfer ? "#0369A1" : "#065F46", 
                              fontSize: "0.72rem", 
                              fontWeight: "600" 
                            }}>
                              {method}
                            </span>
                          </td>
                          <td style={{ padding: "10px", textAlign: "right", color: "#D97706", fontWeight: "600" }}>
                            Rp {(sale.total || 0).toLocaleString("id-ID")}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}