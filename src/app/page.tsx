"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type DashboardData = {
  products: any[];
  sales: any[];
  debts: any[];
  finances: any[];
};
type EntityKey = keyof DashboardData;
type EntityStatus = Record<EntityKey, "loading" | "ok" | "error">;

const emptyData: DashboardData = { products: [], sales: [], debts: [], finances: [] };
const emptyStatus: EntityStatus = { products: "loading", sales: "loading", debts: "loading", finances: "loading" };
const money = (value: number) => `Rp ${Math.round(Number.isFinite(value) ? value : 0).toLocaleString("id-ID")}`;
const finite = (value: unknown) => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};
const cancelled = (sale: any) => ["cancelled", "dibatalkan"].includes(String(sale.status ?? "").trim().toLowerCase());
const isDebtSale = (sale: any) => {
  const value = `${sale.status ?? ""} ${sale.paymentMethod ?? sale.paymentmethod ?? ""}`.toLowerCase();
  return value.includes("bon") || value.includes("piutang") || value.includes("unpaid");
};
const validDate = (value: unknown) => {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

export default function DashboardPage() {
  const [storeName, setStoreName] = useState("Toko Wiwid");
  const [data, setData] = useState<DashboardData>(emptyData);
  const [status, setStatus] = useState<EntityStatus>(emptyStatus);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      try {
        const savedStore = localStorage.getItem("tw_store_name");
        if (savedStore?.trim()) setStoreName(savedStore.trim());
      } catch (storageError) {
        console.warn("Nama toko tidak dapat dibaca dari penyimpanan lokal.", storageError);
      }

      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Data Dashboard belum dapat dimuat.");
      }
      const nextData: DashboardData = {
        products: Array.isArray(result.data?.products) ? result.data.products : [],
        sales: Array.isArray(result.data?.sales) ? result.data.sales : [],
        debts: Array.isArray(result.data?.debts) ? result.data.debts : [],
        finances: Array.isArray(result.data?.finances) ? result.data.finances : [],
      };
      const nextStatus: EntityStatus = {
        products: result.entityStatus?.products === "error" ? "error" : "ok",
        sales: result.entityStatus?.sales === "error" ? "error" : "ok",
        debts: result.entityStatus?.debts === "error" ? "error" : "ok",
        finances: result.entityStatus?.finances === "error" ? "error" : "ok",
      };
      setData(nextData);
      setStatus(nextStatus);
      setErrors(result.errors ?? {});
      setLastUpdated(new Date());

      // Keep existing convenience caches in sync, but never use them as a
      // fallback for dashboard figures because cached records may be stale.
      try {
        if (nextStatus.products === "ok") localStorage.setItem("tw_products", JSON.stringify(nextData.products));
        if (nextStatus.sales === "ok") localStorage.setItem("tw_sales_history", JSON.stringify(nextData.sales));
        if (nextStatus.debts === "ok") localStorage.setItem("kasirq_piutang", JSON.stringify(nextData.debts));
      } catch (storageError) {
        console.warn("Cache Dashboard tidak dapat diperbarui.", storageError);
      }
    } catch (error) {
      console.error("Dashboard data unavailable:", error);
      setErrors({ connection: error instanceof Error ? error.message : "Koneksi Dashboard tidak tersedia." });
      setStatus({ products: "error", sales: "error", debts: "error", finances: "error" });
      setData(emptyData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();
    const handleStorageChange = () => void loadDashboardData();
    const handleFocus = () => void loadDashboardData();
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadDashboardData]);

  const metrics = useMemo(() => {
    const activeSales = data.sales.filter((sale) => !cancelled(sale));
    const debtByInvoice = new Map<string, any>(data.debts.map((debt: any) => [String(debt.trxid ?? debt.trxId ?? ""), debt] as const));
    const outstanding = data.debts.reduce((sum, debt: any) => {
      const debtStatus = String(debt.status ?? "").trim().toLowerCase();
      if (debtStatus === "dibatalkan") return sum;
      return sum + Math.max(0, finite(debt.remainingamount ?? debt.remainingAmount ?? (finite(debt.amount) - finite(debt.paidamount))));
    }, 0);

    // Keep the profit formula consistent with the Keuangan module:
    // non-cancelled sales - HPP - operational outflows. Purchase and sale
    // cancellation entries are excluded from operating outflows there too.
    const productCostBySku = new Map(data.products.map((product: any) => [
      String(product.id ?? product.skuCode ?? ""),
      finite(product.buyPrice ?? product.buyprice),
    ]));
    const hpp = activeSales.reduce((sum, sale: any) => {
      const items = Array.isArray(sale.items) ? sale.items : [];
      return sum + items.reduce((itemSum: number, item: any) => {
        const quantity = finite(item.qty ?? item.quantity);
        const snapshotCost = item.buyPrice ?? item.buyprice;
        const fallbackCost = productCostBySku.get(String(item.skuCode ?? item.productId ?? "")) ?? 0;
        return itemSum + quantity * finite(snapshotCost ?? fallbackCost);
      }, 0);
    }, 0);
    const operationalOutflow = data.finances.reduce((sum, finance: any) => {
      const type = String(finance.type ?? "").toLowerCase();
      const category = String(finance.category ?? "").toLowerCase();
      const isOutflow = type === "keluar" || type === "pengeluaran";
      return isOutflow && category !== "pembelian" && category !== "pembatalan penjualan"
        ? sum + finite(finance.amount) : sum;
    }, 0);
    const revenue = activeSales.reduce((sum, sale: any) => sum + finite(sale.total), 0);
    const lowStock = data.products
      .filter((product: any) => finite(product.stock) <= 5)
      .sort((a: any, b: any) => finite(a.stock) - finite(b.stock));
    const recent = [...data.sales]
      .sort((a: any, b: any) => {
        const aDate = validDate(a.createdAt ?? a.created_at ?? a.date)?.getTime() ?? 0;
        const bDate = validDate(b.createdAt ?? b.created_at ?? b.date)?.getTime() ?? 0;
        return bDate - aDate;
      })
      .slice(0, 6)
      .map((sale: any) => {
        const debt = debtByInvoice.get(String(sale.id ?? ""));
        const debtRemaining = finite((debt as any)?.remainingamount ?? (debt as any)?.remainingAmount);
        const method = String(sale.paymentMethod ?? sale.paymentmethod ?? sale.status ?? "Tunai").toLowerCase();
        const isBon = isDebtSale(sale);
        const paymentLabel = cancelled(sale) ? "Dibatalkan"
          : isBon ? (debt && debtRemaining <= 0 ? "Lunas" : "Piutang")
          : method.includes("transfer") ? "Transfer" : "Tunai";
        return { ...sale, paymentLabel };
      });

    return {
      activeSales,
      revenue,
      profit: revenue - hpp - operationalOutflow,
      outstanding,
      lowStock,
      outOfStock: lowStock.filter((product: any) => finite(product.stock) <= 0).length,
      nearStock: lowStock.filter((product: any) => finite(product.stock) > 0).length,
      recent,
    };
  }, [data]);

  const allCoreReady = status.products === "ok" && status.sales === "ok" && status.debts === "ok" && status.finances === "ok";
  const today = new Date();
  const todaySales = data.sales.filter((sale: any) => {
    const date = validDate(sale.createdAt ?? sale.created_at ?? sale.date);
    return date && date.toDateString() === today.toDateString() && !cancelled(sale);
  }).length;
  const statusText = (key: EntityKey) => status[key] === "error" ? "Data tidak tersedia" : loading ? "Memuat data…" : "Terhubung ke database";

  return (
    <main className="tw-main dashboard-page">
      <section className="dashboard-marquee" aria-label="Informasi operasional toko">
        <div className="dashboard-marquee-track">
          <span>INFORMASI TOKO</span>
          <span>Stok habis: {status.products === "ok" ? metrics.outOfStock : "—"} barang</span>
          <span>Stok menipis: {status.products === "ok" ? metrics.nearStock : "—"} barang</span>
          <span>Transaksi hari ini: {status.sales === "ok" ? todaySales : "—"}</span>
          <span>Piutang aktif: {status.debts === "ok" ? money(metrics.outstanding) : "—"}</span>
        </div>
      </section>

      <header className="dashboard-heading">
        <div>
          <div className="dashboard-eyebrow">RINGKASAN OPERASIONAL</div>
          <h1>Dashboard Toko</h1>
          <p>Pantau penjualan, persediaan, dan piutang dalam satu tampilan.</p>
        </div>
        <div className="dashboard-heading-actions">
          <span className={allCoreReady ? "dashboard-connection is-ok" : "dashboard-connection is-warning"}>
            <i /> {allCoreReady ? "Data tersinkron" : "Ada data yang perlu diperiksa"}
          </span>
          <button type="button" onClick={() => void loadDashboardData()} disabled={loading} className="dashboard-refresh">
            {loading ? "Memuat…" : "↻ Perbarui"}
          </button>
        </div>
      </header>

      {Object.values(errors).some(Boolean) && (
        <section className="dashboard-alert" role="status">
          <strong>Beberapa data belum berhasil dibaca.</strong>
          <ul>{Object.entries(errors).filter((entry): entry is [string, string] => typeof entry[1] === "string" && Boolean(entry[1])).map(([key, message]) => <li key={key}>{message}</li>)}</ul>
          <span>Angka pada bagian yang gagal tidak ditampilkan sebagai angka nol agar tidak menimbulkan salah tafsir.</span>
        </section>
      )}

      <section className="dashboard-metrics" aria-label="Ringkasan bisnis">
        <article className="dashboard-metric metric-revenue">
          <div className="dashboard-metric-top"><span>Omzet Penjualan</span><span className="dashboard-metric-icon">↗</span></div>
          <strong>{status.sales === "ok" ? money(metrics.revenue) : "—"}</strong>
          <small>{status.sales === "ok" ? `${metrics.activeSales.length} transaksi tidak dibatalkan` : statusText("sales")}</small>
        </article>
        <article className="dashboard-metric metric-profit">
          <div className="dashboard-metric-top"><span>Estimasi Keuntungan</span><span className="dashboard-metric-icon">⌁</span></div>
          <strong>{status.sales === "ok" && status.products === "ok" && status.finances === "ok" ? money(metrics.profit) : "—"}</strong>
          <small>{status.sales === "ok" && status.products === "ok" && status.finances === "ok" ? "Omzet − HPP − pengeluaran operasional" : "Menunggu data penjualan, produk, dan keuangan"}</small>
        </article>
        <article className="dashboard-metric metric-debt">
          <div className="dashboard-metric-top"><span>Piutang Belum Lunas</span><span className="dashboard-metric-icon">◷</span></div>
          <strong>{status.debts === "ok" ? money(metrics.outstanding) : "—"}</strong>
          <small>{status.debts === "ok" ? "Sisa tagihan pelanggan" : statusText("debts")}</small>
          <Link href="/piutang">Buka data piutang →</Link>
        </article>
        <article className="dashboard-metric metric-products">
          <div className="dashboard-metric-top"><span>Produk Aktif</span><span className="dashboard-metric-icon">▦</span></div>
          <strong>{status.products === "ok" ? data.products.length.toLocaleString("id-ID") : "—"}</strong>
          <small>{status.products === "ok" ? `${metrics.lowStock.length} produk perlu perhatian stok` : statusText("products")}</small>
          <Link href="/barang">Buka data barang →</Link>
        </article>
      </section>

      <section className="dashboard-lower-grid">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><h2>Monitoring Persediaan</h2><p>Prioritas barang dengan stok paling rendah (batas perhatian 5 unit).</p></div>
            {status.products === "ok" && <span className={metrics.lowStock.length ? "dashboard-count is-warning" : "dashboard-count is-ok"}>{metrics.lowStock.length} perlu perhatian</span>}
          </div>
          {status.products !== "ok" ? <div className="dashboard-empty is-error">Data produk belum dapat dibaca. Periksa koneksi entitas produk.</div>
            : metrics.lowStock.length === 0 ? <div className="dashboard-empty"><span>✓</span><strong>Stok terkendali</strong><p>Tidak ada produk dengan stok 5 unit atau kurang.</p></div>
            : <div className="dashboard-table-wrap"><table className="dashboard-table">
              <thead><tr><th>Barang</th><th>Kode SKU</th><th>Kategori</th><th>Stok tersisa</th><th>Kondisi</th></tr></thead>
              <tbody>{metrics.lowStock.slice(0, 8).map((item: any) => {
                const stock = finite(item.stock);
                const isOut = stock <= 0;
                return <tr key={String(item.id ?? item.skuCode)}>
                  <td><strong>{item.name}</strong></td><td className="dashboard-sku">{item.skuCode || "—"}</td><td>{item.category || "Umum"}</td>
                  <td className="dashboard-stock-value">{stock.toLocaleString("id-ID")} {item.unit || "pcs"}</td>
                  <td><span className={isOut ? "dashboard-pill is-danger" : "dashboard-pill is-warning"}>{isOut ? "Habis" : "Menipis"}</span></td>
                </tr>;
              })}</tbody>
            </table></div>}
          {status.products === "ok" && metrics.lowStock.length > 8 && <div className="dashboard-panel-footer"><span>Menampilkan 8 dari {metrics.lowStock.length} barang.</span><Link href="/barang">Lihat seluruh barang →</Link></div>}
        </article>

        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><h2>Aktivitas Penjualan</h2><p>Transaksi terbaru, termasuk status pembatalan.</p></div>
            <Link className="dashboard-text-link" href="/penjualan">Riwayat lengkap →</Link>
          </div>
          {status.sales !== "ok" ? <div className="dashboard-empty is-error">Data penjualan belum dapat dibaca. Aktivitas tidak ditampilkan.</div>
            : metrics.recent.length === 0 ? <div className="dashboard-empty"><span>▤</span><strong>Belum ada transaksi</strong><p>Aktivitas penjualan akan muncul setelah transaksi tercatat.</p></div>
            : <div className="dashboard-sales-list">{metrics.recent.map((sale: any, index: number) => {
              const date = validDate(sale.createdAt ?? sale.created_at ?? sale.date);
              const label = sale.paymentLabel;
              const tone = label === "Dibatalkan" ? "is-muted" : label === "Piutang" ? "is-warning" : "is-success";
              return <div className="dashboard-sale-row" key={String(sale.id ?? index)}>
                <div className="dashboard-sale-main"><strong>{sale.id || "Transaksi"}</strong><span>{sale.customerName || sale.customername || "Umum"} · {date ? date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "Tanggal tidak tersedia"}</span></div>
                <span className={`dashboard-pill ${tone}`}>{label}</span>
                <strong className="dashboard-sale-total">{money(finite(sale.total))}</strong>
              </div>;
            })}</div>}
        </article>
      </section>

      <footer className="dashboard-footer">
        <span>{lastUpdated ? `Pembaruan terakhir: ${lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}` : loading ? "Sedang membaca data…" : "Data belum diperbarui"}</span>
        <span>{storeName} · Dashboard operasional</span>
      </footer>

      <style jsx>{`
        .dashboard-page { width:100%; min-width:0; }
        .dashboard-marquee { overflow:hidden; background:#101827; color:#e2e8f0; border-bottom:1px solid #334155; padding:11px 0; }
        .dashboard-marquee-track { display:flex; align-items:center; gap:34px; width:max-content; white-space:nowrap; padding-left:100%; animation:dashboardTicker 42s linear infinite; font-size:.78rem; font-weight:600; letter-spacing:.02em; }
        .dashboard-marquee-track span:first-child { color:#93c5fd; letter-spacing:.12em; }
        .dashboard-marquee:hover .dashboard-marquee-track { animation-play-state:paused; }
        @keyframes dashboardTicker { from { transform:translateX(0); } to { transform:translateX(-50%); } }
        .dashboard-heading { margin:22px 24px 0; padding:20px 22px; background:#fff; border:1px solid #e2e8f0; border-radius:14px; display:flex; align-items:center; justify-content:space-between; gap:18px; box-shadow:0 2px 8px rgba(15,23,42,.035); }
        .dashboard-eyebrow { color:#64748b; font-size:.68rem; font-weight:800; letter-spacing:.13em; margin-bottom:5px; }
        .dashboard-heading h1 { color:#0f172a; font-size:1.35rem; line-height:1.25; font-weight:750; }
        .dashboard-heading p { color:#64748b; font-size:.83rem; margin-top:5px; }
        .dashboard-heading-actions { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
        .dashboard-connection { display:inline-flex; align-items:center; gap:7px; font-size:.74rem; font-weight:650; }
        .dashboard-connection i { width:8px; height:8px; border-radius:50%; background:#16a34a; }
        .dashboard-connection.is-warning i { background:#d97706; }
        .dashboard-refresh { border:1px solid #cbd5e1; background:#fff; color:#334155; border-radius:8px; padding:8px 12px; font-size:.78rem; font-weight:650; cursor:pointer; }
        .dashboard-refresh:disabled { opacity:.6; cursor:wait; }
        .dashboard-alert { margin:14px 24px 0; padding:12px 15px; background:#fff7ed; border:1px solid #fed7aa; border-radius:10px; color:#9a3412; font-size:.78rem; }
        .dashboard-alert ul { margin:6px 0 5px 18px; }
        .dashboard-alert span { color:#7c2d12; }
        .dashboard-metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; padding:18px 24px 0; }
        .dashboard-metric { min-width:0; padding:17px 18px; border:1px solid #e2e8f0; border-radius:12px; background:#fff; box-shadow:0 2px 8px rgba(15,23,42,.035); display:flex; flex-direction:column; align-items:flex-start; gap:7px; }
        .dashboard-metric-top { display:flex; justify-content:space-between; align-items:center; width:100%; color:#475569; font-size:.76rem; font-weight:700; }
        .dashboard-metric-icon { display:grid; place-items:center; width:27px; height:27px; border-radius:8px; background:#f1f5f9; color:#475569; font-size:1rem; }
        .dashboard-metric > strong { color:#0f172a; font-size:clamp(1.12rem,1.7vw,1.55rem); line-height:1.3; font-weight:780; overflow-wrap:anywhere; }
        .dashboard-metric small { min-height:30px; color:#64748b; font-size:.7rem; line-height:1.45; }
        .dashboard-metric a,.dashboard-text-link { color:#0369a1; font-size:.73rem; font-weight:700; text-decoration:none; }
        .dashboard-metric a:hover,.dashboard-text-link:hover { text-decoration:underline; }
        .metric-revenue { border-top:3px solid #0d9488; }.metric-profit { border-top:3px solid #0284c7; }.metric-debt { border-top:3px solid #d97706; }.metric-products { border-top:3px solid #7c3aed; }
        .dashboard-lower-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px; padding:18px 24px 0; align-items:start; }
        .dashboard-panel { min-width:0; background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:17px; box-shadow:0 2px 8px rgba(15,23,42,.035); }
        .dashboard-panel-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:14px; }
        .dashboard-panel-heading h2 { color:#0f172a; font-size:.94rem; font-weight:750; }
        .dashboard-panel-heading p { margin-top:4px; color:#64748b; font-size:.7rem; line-height:1.45; }
        .dashboard-count { flex-shrink:0; border-radius:20px; padding:5px 9px; font-size:.66rem; font-weight:700; }
        .dashboard-count.is-warning { color:#92400e; background:#fef3c7; }.dashboard-count.is-ok { color:#166534; background:#dcfce7; }
        .dashboard-table-wrap { width:100%; overflow-x:auto; }
        .dashboard-table { width:100%; border-collapse:collapse; text-align:left; font-size:.72rem; }
        .dashboard-table th { padding:9px 8px; color:#64748b; background:#f8fafc; border-bottom:1px solid #e2e8f0; font-size:.66rem; font-weight:750; white-space:nowrap; }
        .dashboard-table td { padding:11px 8px; color:#475569; border-bottom:1px solid #f1f5f9; vertical-align:middle; }
        .dashboard-table td:first-child { min-width:115px; color:#0f172a; }.dashboard-table td:first-child strong { display:block; overflow-wrap:anywhere; }
        .dashboard-sku { color:#0369a1 !important; font-weight:650; white-space:nowrap; }.dashboard-stock-value { color:#0f172a !important; font-weight:700; white-space:nowrap; }
        .dashboard-pill { display:inline-flex; justify-content:center; white-space:nowrap; border-radius:20px; padding:4px 8px; font-size:.65rem; font-weight:750; }
        .dashboard-pill.is-danger { color:#991b1b; background:#fee2e2; }.dashboard-pill.is-warning { color:#92400e; background:#fef3c7; }.dashboard-pill.is-success { color:#166534; background:#dcfce7; }.dashboard-pill.is-muted { color:#475569; background:#e2e8f0; }
        .dashboard-empty { min-height:150px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; color:#64748b; gap:6px; font-size:.76rem; }
        .dashboard-empty > span { color:#059669; font-size:1.4rem; }.dashboard-empty strong { color:#334155; }.dashboard-empty p { font-size:.7rem; }.dashboard-empty.is-error { color:#b45309; }
        .dashboard-panel-footer { display:flex; align-items:center; justify-content:space-between; gap:10px; padding-top:12px; color:#64748b; font-size:.68rem; }
        .dashboard-sales-list { display:flex; flex-direction:column; }
        .dashboard-sale-row { display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:center; gap:12px; padding:12px 2px; border-bottom:1px solid #f1f5f9; }
        .dashboard-sale-main { min-width:0; display:flex; flex-direction:column; gap:4px; }.dashboard-sale-main strong { color:#0369a1; font-size:.75rem; overflow-wrap:anywhere; }.dashboard-sale-main span { color:#64748b; font-size:.67rem; line-height:1.4; }
        .dashboard-sale-total { color:#0f172a; font-size:.75rem; white-space:nowrap; text-align:right; }
        .dashboard-footer { display:flex; justify-content:space-between; gap:12px; padding:16px 24px 22px; color:#94a3b8; font-size:.66rem; }
        @media(max-width:1100px) { .dashboard-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); }.dashboard-lower-grid { grid-template-columns:1fr; } }
        @media(max-width:650px) { .dashboard-heading { margin:14px 14px 0; padding:16px; align-items:flex-start; flex-direction:column; }.dashboard-heading h1 { font-size:1.15rem; }.dashboard-heading-actions { width:100%; justify-content:space-between; }.dashboard-alert { margin-left:14px; margin-right:14px; }.dashboard-metrics { padding:14px 14px 0; gap:10px; }.dashboard-metric { padding:13px; }.dashboard-metric-top { font-size:.68rem; }.dashboard-metric small { min-height:38px; }.dashboard-lower-grid { padding:14px 14px 0; gap:12px; }.dashboard-panel { padding:13px; }.dashboard-panel-heading { flex-wrap:wrap; }.dashboard-sale-row { grid-template-columns:minmax(0,1fr) auto; gap:8px; }.dashboard-sale-total { grid-column:2; }.dashboard-footer { padding:14px; flex-direction:column; }.dashboard-marquee-track { animation-duration:55s; } }
        @media(prefers-reduced-motion:reduce) { .dashboard-marquee-track { animation:none; width:auto; flex-wrap:wrap; white-space:normal; }.dashboard-marquee-group[aria-hidden="true"] { display:none; }.dashboard-marquee-group { flex-wrap:wrap; padding:0 12px; } }
      `}</style>
    </main>
  );
}
