"use client";

import "./globals.css";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface FeatureSettings {
  barang: boolean;
  kodeBarang: boolean;
  pelanggan: boolean;
  supplier: boolean;
  pembelian: boolean;
  penjualan: boolean;
  keuangan: boolean;
}

export const DEFAULT_FEATURES: FeatureSettings = {
  barang: true,
  kodeBarang: true,
  pelanggan: true,
  supplier: true,
  pembelian: true,
  penjualan: true,
  keuangan: true,
};

type ModuleIconName = "dashboard" | "pos" | "box" | "tag" | "users" | "truck" | "receipt" | "chart" | "wallet" | "settings";

function ModuleIcon({ name }: { name: ModuleIconName }) {
  const common = { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<ModuleIconName, React.ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></>,
    pos: <><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.5L22 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /><path d="M12 7v6m-3-3h6" /></>,
    box: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9" /></>,
    tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1.2" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" /></>,
    truck: <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" /><circle cx="7.5" cy="19" r="2" /><circle cx="18" cy="19" r="2" /></>,
    receipt: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m7 14 4-4 3 3 6-7" /><path d="M16 6h4v4" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M16 15h2" /><path d="M6 5V3h12v2" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" transform="translate(-1 -1) scale(1.08)" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [storeName, setStoreName] = useState("KASIRQ STORE");
  const [appName, setAppName] = useState("KasirQ Retail Management");
  const [appTagline, setAppTagline] = useState("SMART RETAIL MANAGEMENT");
  const [isOnline, setIsOnline] = useState(true);
  const [features, setFeatures] = useState<FeatureSettings>(DEFAULT_FEATURES);
  const [notice, setNotice] = useState<{ id: number; kind: "success" | "error"; message: string } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeId = useRef(0);
  const pathname = usePathname();
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const pageLoadFallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const routeLoadingRef = useRef(false);

  const startPageLoading = () => {
    routeLoadingRef.current = true;
    setIsPageLoading(true);
    if (pageLoadFallbackTimer.current) clearTimeout(pageLoadFallbackTimer.current);
    pageLoadFallbackTimer.current = setTimeout(() => {
      routeLoadingRef.current = false;
      setIsPageLoading(false);
    }, 12000);
  };

  const showNotice = (kind: "success" | "error", message: string) => {
    noticeId.current += 1;
    setNotice({ id: noticeId.current, kind, message });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  };

  const loadSettingsAndFeatures = () => {
    const savedStore = localStorage.getItem("tw_store_name");
    if (savedStore) setStoreName(savedStore);
    const savedAppName = localStorage.getItem("tw_app_name");
    if (savedAppName) setAppName(savedAppName);
    const savedTagline = localStorage.getItem("tw_app_tagline");
    if (savedTagline !== null && savedTagline.trim() !== "" && savedTagline !== "SISTEM KASIR PINTAR") setAppTagline(savedTagline);
    else setAppTagline("SMART RETAIL MANAGEMENT");

    const savedFeatures = localStorage.getItem("kasirq_features");
    if (savedFeatures) {
      try {
        const parsed = JSON.parse(savedFeatures);
        setFeatures(parsed && typeof parsed === "object" ? { ...DEFAULT_FEATURES, ...parsed } : DEFAULT_FEATURES);
      } catch (e) {
        setFeatures(DEFAULT_FEATURES);
      }
    }
  };

  useEffect(() => {
    // Keep the hard-reload cover in place until the document is fully loaded
    // and the browser has painted two frames for the hydrated page.
    const root = document.documentElement;
    let firstFrame = 0;
    let secondFrame = 0;
    let cancelled = false;

    const revealPage = () => {
      if (cancelled) return;
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => {
          if (!cancelled) root.classList.remove("kasirq-hard-reset-loading");
        });
      });
    };

    if (document.readyState === "complete") {
      revealPage();
    } else {
      window.addEventListener("load", revealPage, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", revealPage);
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, []);

  useEffect(() => {
    document.title = `${appName} | ${storeName}`;
  }, [appName, storeName]);

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileSidebarOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  useEffect(() => {
    // Pathname changes only after the destination route has committed to the DOM.
    // Stop the transition at that point instead of waiting for unrelated background API reads.
    if (!routeLoadingRef.current) return;
    routeLoadingRef.current = false;
    if (pageLoadFallbackTimer.current) clearTimeout(pageLoadFallbackTimer.current);
    pageLoadFallbackTimer.current = null;
    setIsPageLoading(false);
  }, [pathname]);

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === pathname && url.search === window.location.search && url.hash) return;
      if (url.pathname !== pathname || url.search !== window.location.search) startPageLoading();
    };
    const handlePopState = () => startPageLoading();
    const handleBeforeUnload = () => {
    // Tutup seluruh konten sebelum browser meninggalkan halaman / hard reload.
    if (pathname !== "/login" && pathname !== "/setup") {
      document.documentElement.classList.add("kasirq-hard-reset-loading");
    }
    startPageLoading();
  };
    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [pathname]);

  useEffect(() => {
    const handleNotice = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: "success" | "error"; message: string }>).detail;
      if (detail?.message) showNotice(detail.kind, detail.message);
    };
    window.addEventListener("kasirq:notice", handleNotice);

    const originalFetch = window.fetch.bind(window);
    const wrappedFetch: typeof window.fetch = async (input, init) => {
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const isApiRequest = url.includes("/api/");
      const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method) && isApiRequest && !url.includes("/api/auth/logout");
      try {
        const response = await originalFetch(input, init);
        if (isMutation) {
          const payload = await response.clone().json().catch(() => null);
          const failed = !response.ok || payload?.success === false;
          const message = failed
            ? (typeof payload?.error === "string" ? payload.error : "Permintaan tidak berhasil. Periksa data dan coba kembali.")
            : (typeof payload?.message === "string" ? payload.message :
              url.includes("/api/purchases") ? "Pembelian berhasil dicatat dan stok telah diperbarui." :
              method === "POST" ? "Data berhasil disimpan." :
              method === "PUT" ? "Perubahan berhasil disimpan." :
              method === "PATCH" ? "Perubahan berhasil diperbarui." : "Data berhasil dihapus.");
          window.dispatchEvent(new CustomEvent("kasirq:notice", { detail: { kind: failed ? "error" : "success", message } }));
        }
        return response;
      } catch (error) {
        if (isMutation) window.dispatchEvent(new CustomEvent("kasirq:notice", { detail: { kind: "error", message: "Koneksi bermasalah. Data belum dapat dipastikan tersimpan." } }));
        throw error;
      }
    };
    window.fetch = wrappedFetch;

    const originalAlert = window.alert.bind(window);
    window.alert = (message?: unknown) => {
      const text = String(message ?? "").trim();
      if (text) window.dispatchEvent(new CustomEvent("kasirq:notice", { detail: { kind: /gagal|belum|tidak dapat|wajib|harus|duplikat|ditolak|kurang/i.test(text) ? "error" : "success", message: text } }));
      else originalAlert(message as string);
    };

    loadSettingsAndFeatures();

    // Prevent mouse-wheel and arrow keys from changing focused numeric fields.
    const preventNumberScroll = (event: WheelEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number" && document.activeElement === target) {
        event.preventDefault();
      }
    };
    const preventNumberArrowChange = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number" &&
          (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
      }
    };
    document.addEventListener("wheel", preventNumberScroll, { capture: true, passive: false });
    document.addEventListener("keydown", preventNumberArrowChange, true);

    const handleStorage = () => {
      loadSettingsAndFeatures();
    };

    window.addEventListener("storage", handleStorage);
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("kasirq:notice", handleNotice);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (pageLoadFallbackTimer.current) clearTimeout(pageLoadFallbackTimer.current);
      if (window.fetch === wrappedFetch) window.fetch = originalFetch;
      window.alert = originalAlert;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("wheel", preventNumberScroll, true);
      document.removeEventListener("keydown", preventNumberArrowChange, true);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  };

  return (
    <html lang="id" className={pathname !== "/login" && pathname !== "/setup" ? "kasirq-hard-reset-loading" : undefined}>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#060911" />
      </head>
      <body>
        {isPageLoading && (
          <div className={`kasirq-page-loading ${pathname !== "/login" && pathname !== "/setup" ? "kasirq-app-loading" : "kasirq-auth-loading"}`} role="progressbar" aria-label="Memuat halaman" aria-valuetext="Halaman sedang dimuat">
            <span />
          </div>
        )}
        {notice && (
          <div key={notice.id} role={notice.kind === "error" ? "alert" : "status"} aria-live="polite" style={{ position: "fixed", top: 18, right: 20, zIndex: 5000, width: "min(420px, calc(100vw - 32px))", padding: "14px 16px", borderRadius: 10, border: `1px solid ${notice.kind === "error" ? "#FCA5A5" : "#86EFAC"}`, background: notice.kind === "error" ? "#FEF2F2" : "#F0FDF4", color: notice.kind === "error" ? "#991B1B" : "#166534", boxShadow: "0 10px 30px rgba(15,23,42,.16)", display: "flex", alignItems: "flex-start", gap: 10, fontSize: "0.9rem", fontWeight: 600 }}>
            <span aria-hidden="true" style={{ fontSize: "1.05rem", lineHeight: 1 }}>{notice.kind === "error" ? "✕" : "✓"}</span>
            <span style={{ flex: 1, lineHeight: 1.45 }}>{notice.message}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pemberitahuan" style={{ border: 0, background: "transparent", color: "inherit", cursor: "pointer", fontSize: "1rem", lineHeight: 1 }}>×</button>
          </div>
        )}
        {pathname === "/login" || pathname === "/setup" ? children : (
        <div className="tw-dashboard" style={{ display: "flex", position: "relative", minHeight: "100vh", overflowX: "hidden" }}>
          <button type="button" className="kasirq-mobile-menu-toggle" aria-label={isMobileSidebarOpen ? "Tutup menu navigasi" : "Buka menu navigasi"} aria-expanded={isMobileSidebarOpen} aria-controls="kasirq-primary-sidebar" onClick={() => setIsMobileSidebarOpen((open) => !open)}>
            <span aria-hidden="true">{isMobileSidebarOpen ? "×" : "☰"}</span>
          </button>
          {isMobileSidebarOpen && <button type="button" className="kasirq-sidebar-backdrop" aria-label="Tutup menu navigasi" onClick={() => setIsMobileSidebarOpen(false)} />}

          {/* SIDEBAR / NAVIGASI KIRI */}
          <div
            id="kasirq-primary-sidebar"
            className={`tw-sidebar-shell${isMobileSidebarOpen ? " is-mobile-open" : ""}`}
            style={{
              width: "260px",
              position: "fixed",
              top: 0,
              left: 0,
              height: "100vh",
              zIndex: 1000,
              backgroundColor: "#090d16",
              boxShadow: "4px 0 20px rgba(0,0,0,0.5)",
              overflow: "hidden",
            }}
          >
            <aside 
              className="tw-sidebar" 
              style={{ 
                width: "260px", 
                height: "100%", 
                boxSizing: "border-box", 
                display: "flex", 
                flexDirection: "column", 
                justifyContent: "space-between", 
                padding: "12px 14px" 
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                  <Link href="/" onClick={() => setIsMobileSidebarOpen(false)} className="tw-brand" style={{ transition: "all 0.2s ease", textDecoration: "none" }}>
                    <div
                      aria-label="Logo KQ KasirQ"
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "11px",
                        background: "linear-gradient(145deg, #087FC2 0%, #07518D 42%, #0B1730 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 4px 11px rgba(11, 23, 48, 0.22)",
                        border: "1px solid rgba(125, 211, 252, 0.35)",
                        flexShrink: 0,
                      }}
                    >
                      <svg width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <text x="3" y="34" fill="#FFFFFF" fontSize="31" fontWeight="900" fontStyle="italic" fontFamily="Arial, sans-serif" letterSpacing="-3">K</text>
                        <text x="22" y="35" fill="#16D65A" fontSize="31" fontWeight="900" fontFamily="Arial, sans-serif" letterSpacing="-2">Q</text>
                      </svg>
                    </div>
                    <span className="tw-brand-copy">
                      <strong style={{ fontSize: "0.85rem" }}>{storeName.endsWith("Q") ? <>{storeName.slice(0, -1)}<span style={{ color: "#16A34A" }}>Q</span></> : storeName}</strong>
                      <small style={{ fontSize: "0.65rem", fontWeight: 700, letterSpacing: "1px", background: "linear-gradient(180deg, #A9C2D8 0%, #5D7F9F 48%, #D0DCE7 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "0 1px 2px rgba(15, 23, 42, 0.16)" }}>{appTagline}</small>
                    </span>
                  </Link>

                </div>

                <div className="tw-nav-label" style={{ fontSize: "0.65rem", margin: "4px 0" }}>WORKSPACE</div>
                <nav className="tw-nav" style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <Link href="/" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="dashboard" /></span>Dashboard Monitoring</Link>
                  <Link href="/kasir" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/kasir" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="pos" /></span>Kasir (POS)</Link>
                </nav>

                <div className="tw-nav-label" style={{ fontSize: "0.65rem", margin: "6px 0 4px 0" }}>MANAJEMEN TOKO</div>
                <nav className="tw-nav" style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  {features.barang !== false && (
                    <Link href="/barang" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/barang" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="box" /></span>Barang</Link>
                  )}
                  {features.kodeBarang !== false && (
                    <Link href="/kode-barang" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/kode-barang" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="tag" /></span>Kode Barang (SKU)</Link>
                  )}
                  {features.pelanggan !== false && (
                    <Link href="/pelanggan" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/pelanggan" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="users" /></span>Pelanggan</Link>
                  )}
                  {features.supplier !== false && (
                    <Link href="/supplier" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/supplier" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="truck" /></span>Supplier</Link>
                  )}
                </nav>

                <div className="tw-nav-label" style={{ fontSize: "0.65rem", margin: "6px 0 4px 0" }}>TRANSAKSI &amp; SISTEM</div>
                <nav className="tw-nav" style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  {features.penjualan !== false && (
                    <Link href="/penjualan" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/penjualan" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="chart" /></span>Penjualan</Link>
                  )}
                  {features.keuangan !== false && (
                    <Link href="/keuangan" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/keuangan" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="wallet" /></span>Keuangan</Link>
                  )}
                  <Link href="/pengaturan" onClick={() => setIsMobileSidebarOpen(false)} className={`tw-nav-link ${pathname === "/pengaturan" ? "tw-nav-active" : ""}`} style={{ padding: "6px 10px", fontSize: "0.85rem" }}><span className="tw-nav-icon"><ModuleIcon name="settings" /></span>Pengaturan</Link>
                </nav>
              </div>

              <div className="tw-sidebar-bottom" style={{ padding: "8px 10px", marginTop: "4px" }}>
                <div
                  className="tw-status-dot"
                  style={{
                    backgroundColor: isOnline ? "#10b981" : "#ef4444",
                    boxShadow: isOnline ? "0 0 8px #10b981" : "0 0 8px #ef4444",
                  }}
                />
                <div>
                  <strong style={{ fontSize: "0.75rem" }}>{storeName}</strong>
                  <small style={{ fontSize: "0.65rem" }}>{isOnline ? "(Online)" : "Offline (Terputus)"}</small>
                </div>
                <button type="button" onClick={handleLogout} style={{ marginLeft: "auto", padding: "7px 9px", borderRadius: "7px", border: "1px solid #475569", background: "#1E293B", color: "#F8FAFC", cursor: "pointer", fontSize: "0.72rem", fontWeight: 600 }}>Keluar</button>
              </div>
            </aside>
          </div>

          {/* KONTEN UTAMA HALAMAN */}
          <div
            className="tw-content-shell"
            style={{
              flex: 1,
              marginLeft: "260px",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              transition: "margin-left 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
            }}
          >
            {children}
          </div>

        </div>
        )}
      </body>
    </html>
  );
}