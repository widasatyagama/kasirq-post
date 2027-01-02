"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type ModuleIconName = "dashboard" | "pos" | "box" | "tag" | "users" | "truck" | "receipt" | "chart" | "wallet" | "settings";

function ModuleIcon({ name }: { name: ModuleIconName }) {
  const common = { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<ModuleIconName, ReactNode> = {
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

export default function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [customLogo, setCustomLogo] = useState<string | null>(null);
  const [storeName, setStoreName] = useState("KASIRQ STORE");
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  };

  const [features, setFeatures] = useState({
    barang: true,
    kodeBarang: true,
    pelanggan: true,
    supplier: true,
    pembelian: true, // Berfungsi untuk mengontrol menu Hutang & Piutang
    penjualan: true,
    keuangan: true,
  });

  const loadSidebarData = () => {
    // 1. Load Status Collapse Sidebar
    const savedState = localStorage.getItem("kasirq_sidebar_collapsed");
    if (savedState) {
      setIsCollapsed(JSON.parse(savedState));
    }

    // 2. Load Logo Kustom & Nama Toko
    const savedLogo = localStorage.getItem("tw_store_logo");
    if (savedLogo) setCustomLogo(savedLogo);

    const savedStore = localStorage.getItem("tw_store_name");
    if (savedStore) setStoreName(savedStore);

    // 3. Load Pengaturan Fitur / Modul
    const savedFeatures = localStorage.getItem("kasirq_features");
    if (savedFeatures) {
      try {
        setFeatures(JSON.parse(savedFeatures));
      } catch (e) {
        // Fallback default
      }
    }
  };

  useEffect(() => {
    loadSidebarData();
    const handleStorageChange = () => loadSidebarData();
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const toggleSidebar = () => {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    localStorage.setItem("kasirq_sidebar_collapsed", JSON.stringify(newState));
  };

  return (
    <aside
      className="tw-sidebar"
      style={{
        width: isCollapsed ? "70px" : "240px",
        padding: isCollapsed ? "20px 10px" : "20px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        background: "#060911",
        minHeight: "100vh",
        transition: "width 0.3s ease, padding 0.3s ease",
        position: "sticky",
        top: 0,
        zIndex: 100,
        boxSizing: "border-box",
      }}
    >
      {/* BRAND / LOGO HEADER DENGAN TOMBOL TOGGLE */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: isCollapsed ? "center" : "space-between",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden" }}>
          {customLogo ? (
            <img
              src={customLogo}
              alt="Logo Toko"
              style={{ width: "32px", height: "32px", objectFit: "contain", borderRadius: "6px", flexShrink: 0 }}
            />
          ) : (
            <div
              style={{
                width: "32px",
                height: "32px",
                background: "#38bdf8",
                color: "#060911",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "6px",
                fontWeight: "700",
                fontSize: "0.9rem",
                flexShrink: 0,
              }}
            >
              {storeName.charAt(0)}
            </div>
          )}
          {!isCollapsed && (
            <div
              className="tw-brand"
              style={{
                fontWeight: "bold",
                fontSize: "1rem",
                color: "#38bdf8",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {storeName}
            </div>
          )}
        </div>

        <button
          onClick={toggleSidebar}
          title={isCollapsed ? "Perluas Sidebar" : "Ciutkan Sidebar"}
          style={{
            background: "rgba(255, 255, 255, 0.08)",
            border: "1px solid rgba(255, 255, 255, 0.15)",
            borderRadius: "6px",
            width: "28px",
            height: "28px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.75rem",
            color: "#fff",
            flexShrink: 0,
            transition: "background 0.2s",
          }}
        >
          {isCollapsed ? "➡️" : "⬅️"}
        </button>
      </div>

      {/* NAVIGASI MENU */}
      <nav style={{ display: "flex", flexDirection: "column", gap: "16px", overflowX: "hidden" }}>
        
        {/* WORKSPACE */}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {!isCollapsed && (
            <span style={{ fontSize: "0.65rem", color: "var(--tw-muted)", textTransform: "uppercase" }}>Workspace</span>
          )}
          <Link
            href="/dashboard"
            title={isCollapsed ? "Dashboard" : ""}
            style={{
              color: pathname === "/dashboard" ? "#38bdf8" : "#fff",
              textDecoration: "none",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "6px 8px",
              borderRadius: "6px",
              background: pathname === "/dashboard" ? "rgba(56, 189, 248, 0.1)" : "transparent",
            }}
          >
            <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="dashboard" /></span>
            {!isCollapsed && <span>Dashboard</span>}
          </Link>
          <Link
            href="/kasir"
            title={isCollapsed ? "Kasir (POS)" : ""}
            style={{
              color: pathname === "/kasir" ? "#38bdf8" : "#fff",
              textDecoration: "none",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "6px 8px",
              borderRadius: "6px",
              background: pathname === "/kasir" ? "rgba(56, 189, 248, 0.1)" : "transparent",
            }}
          >
            <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="pos" /></span>
            {!isCollapsed && <span>Kasir (POS)</span>}
          </Link>
        </div>

        {/* MANAJEMEN TOKO */}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {!isCollapsed && (
            <span style={{ fontSize: "0.65rem", color: "var(--tw-muted)", textTransform: "uppercase" }}>Manajemen Toko</span>
          )}
          {features.barang !== false && (
            <Link
              href="/barang"
              title={isCollapsed ? "Barang" : ""}
              style={{
                color: pathname === "/barang" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/barang" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="box" /></span>
              {!isCollapsed && <span>Barang</span>}
            </Link>
          )}
          {features.kodeBarang !== false && (
            <Link
              href="/kode-barang"
              title={isCollapsed ? "Kode Barang (SKU)" : ""}
              style={{
                color: pathname === "/kode-barang" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/kode-barang" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="tag" /></span>
              {!isCollapsed && <span>Kode Barang (SKU)</span>}
            </Link>
          )}
          {features.pelanggan !== false && (
            <Link
              href="/pelanggan"
              title={isCollapsed ? "Pelanggan" : ""}
              style={{
                color: pathname === "/pelanggan" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/pelanggan" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="users" /></span>
              {!isCollapsed && <span>Pelanggan</span>}
            </Link>
          )}
          {features.supplier !== false && (
            <Link
              href="/supplier"
              title={isCollapsed ? "Supplier" : ""}
              style={{
                color: pathname === "/supplier" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/supplier" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="truck" /></span>
              {!isCollapsed && <span>Supplier</span>}
            </Link>
          )}
        </div>

        {/* TRANSAKSI & SISTEM */}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {!isCollapsed && (
            <span style={{ fontSize: "0.65rem", color: "var(--tw-muted)", textTransform: "uppercase" }}>Transaksi &amp; Sistem</span>
          )}
          {features.pembelian !== false && (
            <Link
              href="/piutang"
              title={isCollapsed ? "Hutang & Piutang" : ""}
              style={{
                color: pathname === "/piutang" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/piutang" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="receipt" /></span>
              {!isCollapsed && <span>Hutang &amp; Piutang</span>}
            </Link>
          )}
          {features.penjualan !== false && (
            <Link
              href="/penjualan"
              title={isCollapsed ? "Penjualan" : ""}
              style={{
                color: pathname === "/penjualan" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/penjualan" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="chart" /></span>
              {!isCollapsed && <span>Penjualan</span>}
            </Link>
          )}
          {features.keuangan !== false && (
            <Link
              href="/keuangan"
              title={isCollapsed ? "Keuangan" : ""}
              style={{
                color: pathname === "/keuangan" ? "#38bdf8" : "#fff",
                textDecoration: "none",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "6px 8px",
                borderRadius: "6px",
                background: pathname === "/keuangan" ? "rgba(56, 189, 248, 0.1)" : "transparent",
              }}
            >
              <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="wallet" /></span>
              {!isCollapsed && <span>Keuangan</span>}
            </Link>
          )}
          <Link
            href="/pengaturan"
            title={isCollapsed ? "Pengaturan" : ""}
            style={{
              color: pathname === "/pengaturan" ? "#38bdf8" : "#fff",
              textDecoration: "none",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "6px 8px",
              borderRadius: "6px",
              background: pathname === "/pengaturan" ? "rgba(56, 189, 248, 0.1)" : "transparent",
            }}
          >
            <span style={{ fontSize: "1rem", minWidth: "20px", textAlign: "center" }}><ModuleIcon name="settings" /></span>
            {!isCollapsed && <span>Pengaturan</span>}
          </Link>
        </div>
        <button type="button" onClick={handleLogout} title={isCollapsed ? "Keluar" : ""} style={{ marginTop: "auto", width: "100%", padding: "9px 10px", border: "1px solid rgba(248,113,113,.35)", borderRadius: 8, background: "rgba(127,29,29,.16)", color: "#FCA5A5", textAlign: isCollapsed ? "center" : "left", cursor: "pointer" }}>
          {isCollapsed ? "↪" : "↪ Keluar"}
        </button>

      </nav>
    </aside>
  );
}