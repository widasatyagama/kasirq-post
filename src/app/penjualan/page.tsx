"use client";

import { useState, useEffect } from "react";

export default function PenjualanPage() {
  const [sales, setSales] = useState<any[]>([]);
  const [storeInfo, setStoreInfo] = useState({
    name: "Toko Wiwid",
    address: "Jl. Gatot Subroto No. 88, Solo",
    phone: "081234567890",
    header: "Selamat Datang di Toko Wiwid",
    footer: "Terima Kasih Atas Kunjungan Anda!",
  });
  
  // State Modal Struk / Receipt Preview
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [isOnline, setIsOnline] = useState(true);

  const loadData = async () => {
    try {
      const salesResponse = await fetch("/api/sales", { cache: "no-store" });
      const salesResult = await salesResponse.json();
      if (!salesResponse.ok || !salesResult.success) throw new Error("Gagal memuat penjualan.");
      const salesData = (salesResult.data || []).map((s: any) => ({
        ...s,
        total: Number(s.total ?? s.totalAmount ?? 0),
        customer_name: s.customerName,
        payment_method: s.paymentMethod,
      }));
      processAndSetSales(salesData);
      localStorage.setItem("tw_sales_history", JSON.stringify(salesData));
    } catch {
      fallbackLoadLocal();
    }

    const sName = localStorage.getItem("tw_store_name");
    const sAddr = localStorage.getItem("tw_store_address");
    const sPhone = localStorage.getItem("tw_store_phone");
    if (sName || sAddr || sPhone) {
      setStoreInfo({
        name: sName || "Toko Wiwid",
        address: sAddr || "Jl. Gatot Subroto No. 88, Solo",
        phone: sPhone || "081234567890",
        header: "Selamat Datang di " + (sName || "Toko Wiwid"),
        footer: "Terima Kasih Atas Kunjungan Anda!",
      });
    }
  };

  const processAndSetSales = (parsedSales: any[]) => {
    const normalized = parsedSales.map((sale: any) => {
      const statusText = String(sale.status || "").toLowerCase();
      const isCancelled = statusText === "cancelled" || statusText === "dibatalkan";
      const methodText = String(sale.paymentMethod ?? sale.payment_method ?? statusText).toLowerCase();
      const isTransfer = methodText.includes("transfer");
      const resolvedMethod = isCancelled ? "dibatalkan" : isTransfer ? "transfer" : "tunai";
      return { ...sale, paymentMethod: resolvedMethod, paidAmount: Number(sale.pay ?? sale.payAmount ?? sale.total ?? 0), remainingAmount: 0 };
    });
    setSales(normalized);
  };

  const fallbackLoadLocal = () => {
    const savedSales = localStorage.getItem("tw_sales_history");
    if (savedSales) {
      try {
        const parsedSales = JSON.parse(savedSales);
        processAndSetSales(parsedSales);
      } catch (e) {
        setSales([]);
      }
    }
  };

  useEffect(() => {
    void loadData();
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleStorageChange = () => void loadData();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  // Hitung Rekapitulasi Berdasarkan paymentMethod (Tunai, Transfer, dan yang sudah Terbayar masuk kas masuk)
  const totalCashSales = sales
    .filter((s) => s.paymentMethod === "tunai" || s.paymentMethod === "transfer" || s.paymentMethod === "terbayar")
    .reduce((sum, s) => sum + (s.total || 0), 0);

  const totalSalesAmount = sales
    .filter((s) => s.paymentMethod !== "dibatalkan")
    .reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);

  // Fungsi Share Struk ke WhatsApp
  const handleShareWhatsApp = (sale: any) => {
    const isCancelled = sale.paymentMethod === "dibatalkan";
    if (isCancelled) { alert("Transaksi yang sudah dibatalkan tidak dapat dibagikan sebagai nota aktif."); return; }
    const isTerbayar = false;
    let text = `*STRUK PENJUALAN - ${storeInfo.name.toUpperCase()}*\n`;
    text += `----------------------------------------\n`;
    text += `No. Invoice : ${sale.id}\n`;
    text += `Tanggal     : ${new Date(sale.date).toLocaleString("id-ID")}\n`;
    text += `Status Nota : ${isBon ? "BON / PIUTANG PELANGGAN" : isTerbayar ? "LUNAS (TERBAYAR)" : "LUNAS (TUNAI/TRANSFER)"}\n`;
    if (sale.customerName) {
      text += `Pelanggan   : ${sale.customerName}\n`;
    }
    text += `----------------------------------------\n`;
    text += `*RILIS ITEM BELANJA:*\n`;
    
    sale.items?.forEach((it: any) => {
      text += `• ${it.name} (${it.qty}x @Rp ${(it.sellPrice || 0).toLocaleString("id-ID")}) = Rp ${(it.qty * it.sellPrice).toLocaleString("id-ID")}\n`;
    });

    text += `----------------------------------------\n`;
    text += `*TOTAL TAGIHAN : Rp ${(sale.total || 0).toLocaleString("id-ID")}*\n`;
    if (!isBon) {
      text += `Pembayaran  : Rp ${(sale.pay || (isTerbayar ? sale.total : 0)).toLocaleString("id-ID")}\n`;
      text += `Keterangan  : Lunas / Terbayar\n`;
    } else {
      text += `Keterangan  : Masuk Catatan Piutang Toko\n`;
    }
    text += `----------------------------------------\n`;
    text += `${storeInfo.footer}\n`;
    text += `Terima kasih telah berbelanja di ${storeInfo.name}!`;

    const encoded = encodeURIComponent(text);
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, "_blank");
  };

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>PENJUALAN &amp; STATUS NOTA</strong>
          </div>
          <div className="tw-topbar-right" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
</div>
        </div>
      </header>

      <div className="tw-content" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
        
        {/* KARTU REKAPITULASI PENJUALAN */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
          
          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #059669", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Penjualan Tunai / Lunas</span>
            <strong style={{ fontSize: "1.4rem", color: "#059669", fontWeight: "700" }}>Rp {totalCashSales.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Transaksi Tunai dan Transfer</span>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #DC2626", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Total Penjualan Bon / Piutang Aktif</span>
            <strong style={{ fontSize: "1.4rem", color: "#DC2626", fontWeight: "700" }}>Rp {totalBonSales.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Belum dilunasi pelanggan</span>
          </div>

          <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "6px", borderLeft: "4px solid #D97706", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
            <span style={{ fontSize: "0.8rem", color: "#334155", fontWeight: "600", textTransform: "uppercase" }}>Akumulasi Seluruh Penjualan</span>
            <strong style={{ fontSize: "1.4rem", color: "#D97706", fontWeight: "700" }}>Rp {totalSalesAmount.toLocaleString("id-ID")}</strong>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: "500" }}>Dari {sales.length} total transaksi</span>
          </div>

        </div>

        {/* TABEL RIWAYAT TRANSAKSI */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Historis Transaksi Kasir</h3>
          </div>

          <div style={{ overflowX: "auto", maxHeight: "480px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #E2E8F0", color: "#334155" }}>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Invoice</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Barang Terjual</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Status Nota</th>
                  <th style={{ padding: "10px", fontWeight: "600" }}>Rincian Pembayaran</th>
                  <th style={{ padding: "10px", textAlign: "right", fontWeight: "600" }}>Detail Nota</th>
                </tr>
              </thead>
              <tbody>
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: "40px", textAlign: "center", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                      Belum ada riwayat transaksi penjualan dari mesin kasir.
                    </td>
                  </tr>
                ) : (
                  sales.map((sale, idx) => {
                    const isTerbayar = sale.paymentMethod === "terbayar";
                    const isTransfer = sale.paymentMethod === "transfer";
                    const isCancelled = sale.paymentMethod === "dibatalkan";
                    
                    return (
                      <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9", transition: "background 0.2s" }}>
                        <td style={{ padding: "10px", verticalAlign: "top" }}>
                          <span style={{ color: "#0284C7", display: "block", fontSize: "0.8rem", fontWeight: "600" }}>{sale.id}</span>
                          <span style={{ color: "#64748B", fontSize: "0.75rem", fontWeight: "500" }}>{sale.date ? new Date(sale.date).toLocaleString("id-ID") : "-"}</span>
                        </td>

                        <td style={{ padding: "10px", verticalAlign: "top" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            {sale.items && sale.items.map((it: any, i: number) => (
                              <div key={i} style={{ color: "#0F172A", fontSize: "0.82rem", fontWeight: "500" }}>
                                • {it.name} <span style={{ color: "#64748B" }}>({it.qty}x @Rp {(it.sellPrice || 0).toLocaleString("id-ID")})</span>
                              </div>
                            ))}
                          </div>
                        </td>

                        {/* STATUS NOTA VISUAL */}
                        <td style={{ padding: "10px", verticalAlign: "top" }}>
                          <span style={{ 
                            padding: "4px 10px", 
                            borderRadius: "6px", 
                            fontSize: "0.75rem", 
                            fontWeight: "600",
                            background: isCancelled ? "#F1F5F9" : isTransfer ? "#E0F2FE" : "#D1FAE5", 
                            color: isCancelled ? "#475569" : isTransfer ? "#0369A1" : "#065F46",
                            border: isCancelled ? "1px solid #CBD5E1" : isTransfer ? "1px solid #BAE6FD" : "1px solid #A7F3D0",
                            display: "inline-block"
                          }}>
                            {isCancelled ? "NOTA: DIBATALKAN" : isTransfer ? "NOTA: TRANSFER" : "NOTA: TUNAI"}
                          </span>
                          {sale.customerName && (
                            <div style={{ fontSize: "0.75rem", color: "#0284C7", marginTop: "6px", fontWeight: "600" }}>
                              Pelanggan: {sale.customerName}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: "10px", verticalAlign: "top", fontSize: "0.82rem" }}>
                          {isBon ? (
                            <div style={{ color: "#DC2626", fontWeight: "600" }}>
                              Sisa Piutang: Rp {Number(sale.remainingAmount ?? sale.total ?? 0).toLocaleString("id-ID")}
                            </div>
                          ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                              <span style={{ color: "#64748B", fontWeight: "500" }}>Bayar: Rp {(sale.pay || (isTerbayar ? sale.total : 0)).toLocaleString("id-ID")}</span>
                              <span style={{ color: "#059669", fontWeight: "500" }}>Kembali: Rp {(sale.change || 0).toLocaleString("id-ID")}</span>
                              <strong style={{ color: "#D97706", fontWeight: "600" }}>Total: Rp {(sale.total || 0).toLocaleString("id-ID")}</strong>
                            </div>
                          )}
                        </td>

                        <td style={{ padding: "10px", verticalAlign: "top", textAlign: "right" }}>
                          <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              onClick={() => setSelectedSale(sale)}
                              style={{ padding: "6px 10px", background: "#0284C7", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "0.75rem", fontWeight: "600" }}
                            >
                              📄 Detail Nota
                            </button>
                            <button
                              type="button"
                              onClick={() => handleShareWhatsApp(sale)}
                              style={{ padding: "6px 10px", background: "#059669", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "0.75rem", fontWeight: "600" }}
                            >
                              💬 Bagikan Nota
                            </button>
                          </div>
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

      {/* MODAL PRATINJAU STRUK */}
      {selectedSale && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.6)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 2000, padding: "20px" }}>
          <div style={{ background: "#FFFFFF", color: "#0F172A", border: "1px solid #CBD5E1", borderRadius: "12px", width: "100%", maxWidth: "400px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" }}>
            
            <div style={{ textAlign: "center", borderBottom: "2px dashed #CBD5E1", paddingBottom: "12px" }}>
              <h2 style={{ fontSize: "1.2rem", fontWeight: "700", color: "#0F172A", margin: "0 0 4px 0" }}>{storeInfo.name.toUpperCase()}</h2>
              <p style={{ fontSize: "0.78rem", fontWeight: "500", color: "#64748B", margin: 0 }}>{storeInfo.address}</p>
              <p style={{ fontSize: "0.78rem", fontWeight: "500", color: "#64748B", margin: "2px 0 0 0" }}>Telp: {storeInfo.phone}</p>
            </div>

            <div style={{ fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: "6px", borderBottom: "1px solid #E2E8F0", paddingBottom: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontWeight: "500", color: "#64748B" }}>No. Invoice:</span>
                <strong style={{ color: "#0F172A", fontWeight: "600" }}>{selectedSale.id}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontWeight: "500", color: "#64748B" }}>Waktu:</span>
                <span style={{ fontWeight: "500", color: "#0F172A" }}>{selectedSale.date ? new Date(selectedSale.date).toLocaleString("id-ID") : "-"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: "500", color: "#64748B" }}>Status Nota:</span>
                <span style={{ 
                  padding: "3px 10px", 
                  borderRadius: "6px", 
                  fontSize: "0.75rem", 
                  fontWeight: "600", 
                  background: selectedSale.paymentMethod === "dibatalkan" ? "#F1F5F9" : "#D1FAE5", 
                  color: selectedSale.paymentMethod === "dibatalkan" ? "#475569" : "#065F46" 
                }}>
                  {selectedSale.paymentMethod === "dibatalkan" ? "STATUS: DIBATALKAN" : "STATUS: LUNAS / TERBAYAR"}
                </span>
              </div>
              {selectedSale.customerName && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontWeight: "500", color: "#64748B" }}>Nama Pelanggan:</span>
                  <strong style={{ color: "#0284C7", fontWeight: "600" }}>{selectedSale.customerName}</strong>
                </div>
              )}
            </div>

            <div style={{ borderBottom: "2px dashed #CBD5E1", paddingBottom: "10px", maxHeight: "180px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
              {selectedSale.items?.map((it: any, i: number) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                  <div>
                    <div style={{ color: "#0F172A", fontWeight: "600" }}>{it.name}</div>
                    <div style={{ fontSize: "0.75rem", fontWeight: "500", color: "#64748B" }}>{it.qty} x @Rp {(it.sellPrice || 0).toLocaleString("id-ID")}</div>
                  </div>
                  <div style={{ color: "#0F172A", fontWeight: "600", alignSelf: "center" }}>
                    Rp {(it.qty * it.sellPrice).toLocaleString("id-ID")}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.85rem", background: "#F8FAFC", padding: "10px", borderRadius: "8px", border: "1px solid #E2E8F0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "600" }}>
                <span style={{ color: "#0F172A" }}>TOTAL BELANJA:</span>
                <span style={{ color: "#D97706", fontSize: "1.05rem", fontWeight: "700" }}>Rp {(selectedSale.total || 0).toLocaleString("id-ID")}</span>
              </div>
              {true ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", fontWeight: "500", fontSize: "0.8rem" }}>
                    <span>Bayar:</span>
                    <span>Rp {(selectedSale.pay || selectedSale.total || 0).toLocaleString("id-ID")}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#059669", fontWeight: "600", fontSize: "0.8rem" }}>
                    <span>Kembalian:</span>
                    <span>Rp {(selectedSale.change || 0).toLocaleString("id-ID")}</span>
                  </div>
                </>
              ) : null}
            </div>

            <div style={{ textAlign: "center", borderTop: "2px dashed #CBD5E1", paddingTop: "10px" }}>
              <p style={{ fontSize: "0.8rem", fontWeight: "600", color: "#0F172A", margin: 0 }}>{storeInfo.footer}</p>
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
              <button
                type="button"
                onClick={() => handleShareWhatsApp(selectedSale)}
                style={{ flex: 1, padding: "10px", background: "#059669", color: "#fff", border: "none", borderRadius: "8px", fontWeight: "600", cursor: "pointer", fontSize: "0.85rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <span>💬</span> Share WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                style={{ padding: "10px 16px", background: "#F1F5F9", color: "#334155", border: "1px solid #CBD5E1", borderRadius: "8px", fontWeight: "600", cursor: "pointer", fontSize: "0.85rem" }}
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}