"use client";

import { useState, useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";

export default function KasirPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [scanBuffer, setScanBuffer] = useState("");
  const [payAmount, setPayAmount] = useState<number | "">("");
  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  const [customerName, setCustomerName] = useState("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerTier, setNewCustomerTier] = useState<"retail" | "wholesale">("retail");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) || null;
  const activeCustomerPriceMode: "retail" | "wholesale" = selectedCustomer?.price_tier === "wholesale" ? "wholesale" : "retail";
  const [isOnline, setIsOnline] = useState(true);
  const [message, setMessage] = useState("");

  // STATE BARU UNTUK PENCARIAN
  const [searchQuery, setSearchQuery] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [modalPriceType, setModalPriceType] = useState<"retail" | "wholesale">("retail");
  const [qtyMode, setQtyMode] = useState("1");
  const [customQty, setCustomQty] = useState("1");

  const [isKasirScanning, setIsKasirScanning] = useState(false);
  const kasirScannerRef = useRef<Html5QrcodeScanner | null>(null);

  const lastKeyTimeRef = useRef<number>(0);

  const loadProducts = async () => {
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "Gagal memuat produk.");
      }
      const activeOnly = result.data.filter((p: any) => p.isActive !== false && p.status !== "inactive" && p.status !== "archived");
      setProducts(activeOnly);
      localStorage.setItem("tw_products", JSON.stringify(activeOnly));
    } catch {
      fallbackLoadLocal();
    }
  };

  const fallbackLoadLocal = () => {
    const saved = localStorage.getItem("tw_products");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const activeOnly = parsed.filter((p: any) => p.isActive !== false && p.status !== "inactive" && p.status !== "archived");
        setProducts(activeOnly);
      } catch {
        setProducts([]);
      }
    }
  };

  useEffect(() => {
    loadProducts();
    fetch("/api/customers", { cache: "no-store" }).then(r => r.json()).then(r => { if (r.success && Array.isArray(r.data)) setCustomers(r.data); }).catch(() => {});

    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const handleStorageChange = () => {
      loadProducts();
    };
    window.addEventListener("storage", handleStorageChange);

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT" && ((e.target as HTMLElement).getAttribute("type") === "number" || (e.target as HTMLElement).getAttribute("type") === "text")) {
        return;
      }

      const currentTime = Date.now();
      lastKeyTimeRef.current = currentTime;

      if (e.key === "Enter") {
        if (scanBuffer.trim().length > 0) {
          processScannedCode(scanBuffer.trim());
          setScanBuffer("");
        }
      } else if (e.key.length === 1) {
        setScanBuffer((prev) => prev + e.key);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("keydown", handleGlobalKeyDown);
      if (kasirScannerRef.current) {
        kasirScannerRef.current.clear().catch(() => {});
      }
    };
  }, [scanBuffer]);

  const toggleKasirCamera = () => {
    if (isKasirScanning) {
      if (kasirScannerRef.current) {
        kasirScannerRef.current.clear().catch(() => {});
        kasirScannerRef.current = null;
      }
      setIsKasirScanning(false);
    } else {
      setIsKasirScanning(true);
      setTimeout(() => {
        const scanner = new Html5QrcodeScanner(
          "reader-kasir",
          { fps: 10, qrbox: { width: 250, height: 150 } },
          false
        );
        scanner.render(
          (decodedText) => {
            processScannedCode(decodedText.trim());
            scanner.clear().catch(() => {});
            kasirScannerRef.current = null;
            setIsKasirScanning(false);
          },
          (error) => {}
        );
        kasirScannerRef.current = scanner;
      }, 150);
    }
  };

  const getProductPrice = (product: any, type: "retail" | "wholesale") => {
    if (type === "wholesale") {
      return Number(product.wholesalePrice || product.retailPrice || product.sellPrice || 0);
    }
    return Number(product.retailPrice || product.sellPrice || 0);
  };

  const handleOpenModal = (product: any) => {
    setSelectedProduct(product);
    setModalPriceType(activeCustomerPriceMode);
    setQtyMode("1");
    setCustomQty("1");
    setIsModalOpen(true);
  };

  const calculateModalResult = () => {
    if (!selectedProduct) return { qty: 1, unitPrice: 0, totalPrice: 0, buyPriceUnit: 0 };

    const baseBuy = Number(selectedProduct.buyPrice || 0);
    const baseRetail = Number(selectedProduct.retailPrice || selectedProduct.sellPrice || 0);
    const baseWholesale = Number(selectedProduct.wholesalePrice || baseRetail);
    const activeBaseUnit = modalPriceType === "wholesale" ? baseWholesale : baseRetail;

    let qty = 1;
    let totalPrice = activeBaseUnit;

    if (qtyMode === "1/5") {
      qty = 0.2;
      totalPrice = activeBaseUnit * 0.2;
    } else if (qtyMode === "1/4") {
      qty = 0.25;
      totalPrice = activeBaseUnit * 0.25;
    } else if (qtyMode === "1/2") {
      qty = 0.5;
      totalPrice = activeBaseUnit * 0.5;
    } else if (qtyMode === "1") {
      qty = 1;
      totalPrice = activeBaseUnit;
    } else if (qtyMode === "2") {
      qty = 2;
      totalPrice = activeBaseUnit * 2;
    } else {
      qty = parseFloat(customQty) || 1;
      totalPrice = activeBaseUnit * qty;
    }

    const unitPrice = qty > 0 ? totalPrice / qty : activeBaseUnit;
    const buyPriceUnit = baseBuy;

    return { qty, unitPrice, totalPrice, buyPriceUnit };
  };

  const handleConfirmAddToCart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const { qty, unitPrice, totalPrice, buyPriceUnit } = calculateModalResult();

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(
        (item) => item.skuCode === selectedProduct.skuCode && item.priceMode === modalPriceType
      );

      if (existingIndex > -1) {
        const updated = [...prevCart];
        const currentItem = updated[existingIndex];
        const newQty = Number((currentItem.qty + qty).toFixed(4));
        updated[existingIndex] = {
          ...currentItem,
          qty: newQty,
          sellPrice: unitPrice,
          buyPrice: buyPriceUnit,
        };
        return updated;
      } else {
        return [
          ...prevCart,
          {
            ...selectedProduct,
            qty,
            sellPrice: unitPrice,
            buyPrice: buyPriceUnit,
            priceMode: modalPriceType,
          },
        ];
      }
    });

    setMessage(`✓ ${selectedProduct.name} (${qty} ${selectedProduct.unit || "kg"}) ditambahkan ke keranjang`);
    setTimeout(() => setMessage(""), 2500);
    setIsModalOpen(false);
    setSelectedProduct(null);
  };

  const processScannedCode = (code: string) => {
    const found = products.find(
      (p) =>
        p.skuCode?.toLowerCase() === code.toLowerCase() ||
        p.name?.toLowerCase() === code.toLowerCase()
    );

    if (found) {
      handleOpenModal(found);
    } else {
      setMessage(`❌ SKU/Barang "${code}" tidak ditemukan atau non-aktif`);
      setTimeout(() => setMessage(""), 3000);
    }
  };

  const handleItemPriceModeChange = (skuCode: string, mode: "retail" | "wholesale") => {
    setCart((prevCart) =>
      prevCart.map((item) => {
        if (item.skuCode === skuCode) {
          const newPrice = getProductPrice(item, mode);
          return { ...item, priceMode: mode, sellPrice: newPrice };
        }
        return item;
      })
    );
  };

  // FILTER PRODUK BERDASARKAN PENCARIAN SKU / NAMA
  const filteredProducts = products.filter((p) =>
    p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.skuCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalCart = cart.reduce((sum, item) => sum + (item.sellPrice || 0) * item.qty, 0);
  const changeAmount = paymentMethod === "cash" && typeof payAmount === "number" && payAmount >= totalCart ? payAmount - totalCart : 0;


  const handleSaveCustomerFromKasir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) { alert("Nama pelanggan wajib diisi."); return; }
    setSavingCustomer(true);
    try {
      const response = await fetch("/api/customers", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCustomerName.trim(), phone: newCustomerPhone.trim(), address: newCustomerAddress.trim(), priceTier: newCustomerTier }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.data?.id) { alert(result.error || "Pelanggan gagal disimpan."); return; }
      const saved = result.data;
      const refreshed = await fetch("/api/customers", { cache: "no-store" });
      const freshResult = await refreshed.json();
      const list = refreshed.ok && freshResult.success && Array.isArray(freshResult.data) ? freshResult.data : [...customers.filter((item) => item.id !== saved.id), saved];
      setCustomers(list);
      localStorage.setItem("tw_customers", JSON.stringify(list));
      setSelectedCustomerId(saved.id);
      setCustomerName(saved.name);
      const mode = saved.price_tier === "wholesale" ? "wholesale" : "retail";
      setModalPriceType(mode);
      setCart(current => current.map(item => ({ ...item, priceMode: mode, sellPrice: getProductPrice(item, mode) })));
      setNewCustomerName(""); setNewCustomerPhone(""); setNewCustomerAddress(""); setNewCustomerTier("retail");
      setIsCustomerModalOpen(false);
      setMessage(result.existing ? "Pelanggan sudah terdaftar dan dipilih." : "Pelanggan baru tersimpan dan dipilih.");
      setTimeout(() => setMessage(""), 3500);
    } catch { alert("Koneksi gagal. Pelanggan belum dipastikan tersimpan."); }
    finally { setSavingCustomer(false); }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert("Keranjang masih kosong! Silakan pilih barang terlebih dahulu.");
      return;
    }
    if (!isOnline) {
      alert("Transaksi membutuhkan koneksi server. Data lokal tidak akan dianggap sebagai transaksi berhasil.");
      return;
    }
    if (paymentMethod === "cash" && (typeof payAmount !== "number" || payAmount < totalCart)) {
      alert("Nominal pembayaran tunai kurang dari total belanja!");
      return;
    }
    if (paymentMethod === "piutang" && !selectedCustomerId) {
      alert("Mohon masukkan nama pelanggan untuk transaksi Bon (Piutang)!");
      return;
    }

    const transactionStatus = paymentMethod === "transfer" ? "Transfer" : paymentMethod === "piutang" ? "Bon" : "Tunai";
    const transactionId = "TRX-" + Date.now();
    const resolvedCustomer = selectedCustomer?.name || customerName.trim() || (paymentMethod === "piutang" ? "Pelanggan Bon" : "Umum / Tunai");
    const paidAmount = paymentMethod === "cash" ? Number(payAmount) : paymentMethod === "transfer" ? totalCart : 0;
    const transaction = {
      id: transactionId,
      date: new Date().toISOString(),
      items: cart,
      total: Number(totalCart.toFixed(2)),
      pay: paidAmount,
      change: paymentMethod === "cash" ? Number(changeAmount.toFixed(2)) : 0,
      status: transactionStatus,
      customerName: resolvedCustomer,
      customerId: selectedCustomerId || null,
      paymentMethod,
    };

    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(transaction),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        // The server may confirm that the sale row was already committed while
        // detecting a missing dependent ledger. Clear the cart to prevent a
        // second checkout; show the invoice so the record can be reconciled.
        if (result.transactionSaved) {
          setCart([]);
          setPayAmount("");
          setCustomerName("");
          setSelectedCustomerId("");
          setMessage(`⚠️ ${result.error || "Transaksi tersimpan tetapi pencatatan turunannya perlu diperiksa."} Invoice: ${result.invoiceNo || transactionId}`);
        }
        alert(result.error || "Transaksi gagal disimpan.");
        return;
      }

      const savedHistory = JSON.parse(localStorage.getItem("tw_sales_history") || "[]");
      localStorage.setItem("tw_sales_history", JSON.stringify([{ ...transaction, customerName: resolvedCustomer }, ...savedHistory]));
      await loadProducts();

      setMessage(`✓ Transaksi Berhasil! Status (${transactionStatus}) & Pelanggan (${resolvedCustomer}) tercatat.`);
      setCart([]);
      setPayAmount("");
      setCustomerName("");
      setSelectedCustomerId("");
      setTimeout(() => setMessage(""), 4000);
    } catch {
      alert("Koneksi gagal. Transaksi belum dipastikan tersimpan. Periksa riwayat sebelum mencoba kembali.");
    }
  };

  const modalPreview = calculateModalResult();

  return (
    <div className="tw-main" style={{ animation: "fadeIn 0.3s ease-in-out", width: "100%", boxSizing: "border-box" }}>
      
      {/* TOPBAR DENGAN CARD HEADER SOLID ELEGAN */}
      <header className="tw-topbar" style={{ background: "transparent", borderBottom: "none", padding: "16px 24px 0 24px" }}>
        <div className="tw-header-card" style={{ width: "100%", backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "10px", padding: "12px 20px", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="tw-breadcrumb">
            <strong style={{ color: "#0F172A", fontSize: "0.95rem", fontWeight: "700" }}>KASIR POS (POINT OF SALES)</strong>
          </div>
          <div className="tw-topbar-right" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              type="button"
              onClick={toggleKasirCamera}
              style={{ background: isKasirScanning ? "#DC2626" : "#0284C7", color: "#fff", border: "none", padding: "6px 12px", borderRadius: "6px", fontSize: "0.8rem", fontWeight: "600", cursor: "pointer" }}
            >
              {isKasirScanning ? "Tutup Kamera Scan" : "📷 Scan Kamera POS"}
            </button>
</div>
        </div>
      </header>

      {isKasirScanning && (
        <div style={{ margin: "15px 20px 0 20px", background: "#FFFFFF", padding: "16px", borderRadius: "10px", border: "1px solid #CBD5E1", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ color: "#0F172A", fontSize: "0.85rem", fontWeight: "600", marginBottom: "8px" }}>📸 Arahkan Barcode / QR Produk ke Kamera POS:</div>
          <div id="reader-kasir" style={{ width: "100%", maxWidth: "400px" }}></div>
        </div>
      )}

      <div className="tw-content" style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "20px", padding: "24px" }}>
        
        {/* KOLOM KIRI: KATALOG PRODUK & KOLOM PENCARIAN */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Katalog Product</h3>
          </div>

          {/* INPUT KOLOM PENCARIAN BERDASARKAN SKU / NAMA */}
          <div>
            <input
              type="text"
              placeholder="🔍 Cari berdasarkan Nama Produk atau Kode SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 14px",
                backgroundColor: "#F8FAFC",
                border: "1px solid #CBD5E1",
                borderRadius: "8px",
                fontSize: "0.85rem",
                color: "#0F172A",
                outline: "none",
                boxSizing: "border-box"
              }}
            />
          </div>

          {message && (
            <div style={{ padding: "12px", background: message.includes("❌") ? "#FEE2E2" : "#D1FAE5", color: message.includes("❌") ? "#991B1B" : "#065F46", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", border: message.includes("❌") ? "1px solid #FCA5A5" : "1px solid #A7F3D0" }}>
              {message}
            </div>
          )}

          <div style={{ padding: "12px 14px", background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: "8px" }}>
            <span style={{ fontSize: "0.8rem", color: "#1E3A8A", fontWeight: "500", display: "block", lineHeight: "1.4" }}>
              💡 Gunakan Alat Scanner, Scan Kamera POS, ketik di kolom pencarian, atau klik produk di bawah untuk mengatur takaran &amp; tingkat harga.
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "12px", maxHeight: "380px", overflowY: "auto" }}>
            {filteredProducts.length === 0 ? (
              <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "30px", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                Produk atau SKU tidak ditemukan.
              </div>
            ) : (
              filteredProducts.map((p, idx) => (
                <div
                  key={idx}
                  onClick={() => handleOpenModal(p)}
                  style={{
                    padding: "12px",
                    background: "#F8FAFC",
                    border: "1px solid #CBD5E1",
                    borderRadius: "8px",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "8px"
                  }}
                >
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#0284C7", fontWeight: "600", display: "block" }}>{p.skuCode}</span>
                    <span style={{ fontSize: "0.85rem", color: "#0F172A", display: "block", fontWeight: "600", marginTop: "2px" }}>{p.name}</span>
                    <span style={{ fontSize: "0.75rem", color: "#475569", fontWeight: "500" }}>Stok: {p.stock} {p.unit || "kg"}</span>
                  </div>
                  <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "6px", display: "flex", flexDirection: "column", gap: "2px" }}>
                    <span style={{ fontSize: "0.8rem", color: "#059669", fontWeight: "600" }}>R: Rp {Number(p.retailPrice || p.sellPrice || 0).toLocaleString("id-ID")}</span>
                    <span style={{ fontSize: "0.8rem", color: "#D97706", fontWeight: "600" }}>G: Rp {Number(p.wholesalePrice || 0).toLocaleString("id-ID")}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* KOLOM KANAN: KERANJANG & CHECKOUT */}
        <div className="tw-card" style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px", height: "fit-content", boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)" }}>
          <h3 className="tw-card-title" style={{ margin: 0, color: "#0F172A", fontSize: "1rem", fontWeight: "600" }}>Keranjang Belanja</h3>

          <div style={{ maxHeight: "220px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
            {cart.length === 0 ? (
              <div style={{ textAlign: "center", padding: "30px", color: "#64748B", fontSize: "0.85rem", fontWeight: "500" }}>
                Keranjang kosong.
              </div>
            ) : (
              cart.map((item, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "8px", gap: "10px" }}>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: "0.85rem", color: "#0F172A", display: "block", fontWeight: "600" }}>{item.name}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                      <span style={{ fontSize: "0.75rem", color: "#475569", fontWeight: "500" }}>Qty: {item.qty} {item.unit || ""}</span>
                      <span
                        aria-label={selectedCustomerId ? (activeCustomerPriceMode === "wholesale" ? "Harga grosir" : "Harga eceran") : ((item.priceMode || "retail") === "wholesale" ? "Harga grosir" : "Harga eceran")}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "2px 8px",
                          background: "#E0F2FE",
                          border: "1px solid #BAE6FD",
                          borderRadius: "999px",
                          color: "#0369A1",
                          fontSize: "0.72rem",
                          fontWeight: "700",
                          lineHeight: 1.4,
                        }}
                      >
                        {selectedCustomerId
                          ? (activeCustomerPriceMode === "wholesale" ? "Grosir" : "Eceran")
                          : ((item.priceMode || "retail") === "wholesale" ? "Grosir" : "Eceran")}
                      </span>
                    </div>
                  </div>
                  <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#059669" }}>
                    Rp {((item.sellPrice || 0) * item.qty).toLocaleString("id-ID")}
                  </span>
                </div>
              ))
            )}
          </div>

          <div style={{ borderTop: "2px solid #E2E8F0", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem", fontWeight: "700", color: "#0F172A" }}>
              <span>Total Belanja:</span>
              <span style={{ color: "#059669" }}>Rp {totalCart.toLocaleString("id-ID")}</span>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Metode Pembayaran</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  background: "#FFFFFF",
                  border: "1px solid #CBD5E1",
                  borderRadius: "8px",
                  color: "#0F172A",
                  fontSize: "0.85rem",
                  fontWeight: "500",
                }}
              >
                <option value="cash">💵 Tunai</option>
                <option value="piutang">📝 Bon (Piutang)</option>
                <option value="transfer">💳 Transfer</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", color: paymentMethod === "piutang" ? "#DC2626" : "#334155", marginBottom: "4px", fontWeight: "600" }}>
                Pelanggan {paymentMethod === "piutang" ? "(Wajib untuk Bon)" : "(Opsional)"}
              </label>
              <select value={selectedCustomerId} onChange={(e) => {
                const id = e.target.value;
                setSelectedCustomerId(id);
                const customer = customers.find((entry) => entry.id === id);
                setCustomerName(customer?.name || "");
                const mode = customer?.price_tier === "wholesale" ? "wholesale" : "retail";
                setModalPriceType(mode);
                setCart(current => current.map(item => ({ ...item, priceMode: mode, sellPrice: getProductPrice(item, mode) })));
              }} style={{ width: "100%", padding: "10px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem" }}>
                <option value="">Pelanggan umum (harga eceran)</option>
                {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name} — {customer.price_tier === "wholesale" ? "Harga Grosir" : "Harga Eceran"}</option>)}
              </select>
              <small style={{ display: "block", marginTop: 4, color: "#64748B" }}>Skema harga otomatis mengikuti data pelanggan. Pelanggan umum memakai harga eceran.</small>
              <button type="button" onClick={() => setIsCustomerModalOpen(true)} style={{ marginTop: "8px", padding: "8px 12px", background: "#EFF6FF", color: "#0369A1", border: "1px solid #BFDBFE", borderRadius: "7px", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer" }}>+ Tambah Pelanggan Baru</button>
            </div>

            {paymentMethod === "cash" && (
              <>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "4px", fontWeight: "600" }}>Nominal Uang Tunai</label>
                  <input
                    type="number"
                    placeholder="0"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value === "" ? "" : Number(e.target.value))}
                    style={{ width: "100%", padding: "10px 12px", background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "8px", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500" }}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", fontWeight: "600" }}>
                  <span style={{ color: "#475569" }}>Kembalian:</span>
                  <span style={{ color: "#0284C7" }}>Rp {changeAmount.toLocaleString("id-ID")}</span>
                </div>
              </>
            )}

            <button
              onClick={handleCheckout}
              className="tw-btn tw-btn-primary"
              style={{
                padding: "12px",
                fontWeight: "600",
                fontSize: "0.9rem",
                marginTop: "6px",
                cursor: "pointer",
                background: paymentMethod === "piutang" ? "#DC2626" : "#059669",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "8px",
                boxShadow: "0 2px 6px rgba(0,0,0,0.1)"
              }}
            >
              P E M B A Y A R A N
            </button>
          </div>
        </div>

      </div>


      {isCustomerModalOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, padding: 16 }}>
          <form onSubmit={handleSaveCustomerFromKasir} style={{ width: "100%", maxWidth: 440, background: "#fff", borderRadius: 12, padding: 22, display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 12px 36px rgba(0,0,0,.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ color: "#0F172A", fontSize: "1rem" }}>Tambah Pelanggan</strong>
              <button type="button" onClick={() => setIsCustomerModalOpen(false)} style={{ border: 0, background: "transparent", fontSize: 20, cursor: "pointer", color: "#64748B" }}>×</button>
            </div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Nama Pelanggan *
              <input required value={newCustomerName} onChange={e => setNewCustomerName(e.target.value)} placeholder="Nama pelanggan" style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>No. Telepon / WhatsApp
              <input value={newCustomerPhone} onChange={e => setNewCustomerPhone(e.target.value)} placeholder="Nomor telepon" style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Alamat
              <input value={newCustomerAddress} onChange={e => setNewCustomerAddress(e.target.value)} placeholder="Alamat pelanggan" style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A" }} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>Kategori Harga
              <select value={newCustomerTier} onChange={e => setNewCustomerTier(e.target.value as "retail" | "wholesale")} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, border: "1px solid #CBD5E1", borderRadius: 7, color: "#0F172A", background: "#fff" }}>
                <option value="retail">Eceran</option><option value="wholesale">Grosir</option>
              </select>
            </label>
            <button disabled={savingCustomer} type="submit" style={{ padding: 11, border: 0, borderRadius: 7, background: "#059669", color: "#fff", fontWeight: 700, cursor: savingCustomer ? "wait" : "pointer" }}>{savingCustomer ? "Menyimpan..." : "Simpan & Pilih Pelanggan"}</button>
          </form>
        </div>
      )}

      {/* MODAL PENGATURAN TAKARAN & HARGA */}
      {isModalOpen && selectedProduct && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: "16px" }}>
          <div style={{ backgroundColor: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: "12px", width: "100%", maxWidth: "420px", padding: "24px", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" }}>
            <span style={{ color: "#0F172A", display: "block", marginBottom: "4px", fontSize: "1.1rem", fontWeight: "600" }}>Atur Takaran &amp; Harga</span>
            <span style={{ color: "#0284C7", display: "block", fontSize: "0.85rem", fontWeight: "600", marginBottom: "16px" }}>
              {selectedProduct.name} <span style={{ color: "#64748B", fontWeight: "400" }}>(Stok: {selectedProduct.stock} {selectedProduct.unit || "kg"})</span>
            </span>

            <form onSubmit={handleConfirmAddToCart} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "6px", fontWeight: "600" }}>Skema Harga Aktif</label>
                <div style={{ padding: "10px 12px", border: "1px solid #CBD5E1", borderRadius: 6, background: modalPriceType === "wholesale" ? "#FEF3C7" : "#D1FAE5", color: modalPriceType === "wholesale" ? "#92400E" : "#065F46", fontSize: "0.82rem", fontWeight: 700 }}>
                  {modalPriceType === "wholesale" ? "Harga Grosir pelanggan terpilih" : "Harga Eceran"}
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", color: "#334155", marginBottom: "6px", fontWeight: "600" }}>Pilih Takaran / Qty ({selectedProduct.unit || "kg"})</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginBottom: "8px" }}>
                  {[
                    { label: "1/5 (0.2)", val: "1/5" },
                    { label: "1/4 (0.25)", val: "1/4" },
                    { label: "1/2 (0.5)", val: "1/2" },
                    { label: "1 Penuh", val: "1" },
                    { label: "2 Penuh", val: "2" },
                    { label: "Custom", val: "custom" },
                  ].map((btn) => (
                    <button
                      key={btn.val}
                      type="button"
                      onClick={() => setQtyMode(btn.val)}
                      style={{
                        padding: "10px",
                        borderRadius: "6px",
                        border: qtyMode === btn.val ? "2px solid #0284C7" : "1px solid #CBD5E1",
                        background: qtyMode === btn.val ? "#E0F2FE" : "#F8FAFC",
                        color: qtyMode === btn.val ? "#0369A1" : "#0F172A",
                        fontSize: "0.8rem",
                        fontWeight: "600",
                        cursor: "pointer",
                      }}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                {qtyMode === "custom" && (
                  <input
                    type="number"
                    step="any"
                    autoFocus
                    placeholder="Masukkan jumlah bebas (misal: 1.5)"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: "6px", backgroundColor: "#FFFFFF", border: "1px solid #0284C7", color: "#0F172A", fontSize: "0.85rem", fontWeight: "500", boxSizing: "border-box" }}
                  />
                )}
              </div>

              <div style={{ padding: "14px", background: "#F1F5F9", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #CBD5E1" }}>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#475569", display: "block", fontWeight: "500" }}>Subtotal ({modalPriceType.toUpperCase()}):</span>
                  <span style={{ fontSize: "0.85rem", color: "#0284C7", fontWeight: "600" }}>{modalPreview.qty} {selectedProduct.unit || "unit"}</span>
                </div>
                <span style={{ fontSize: "1.1rem", color: "#059669", fontWeight: "700" }}>
                  Rp {modalPreview.totalPrice.toLocaleString("id-ID")}
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{ background: "transparent", border: "1px solid #CBD5E1", color: "#475569", borderRadius: "6px", padding: "10px 16px", cursor: "pointer", fontSize: "0.8rem", fontWeight: "600" }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{ background: "#0284C7", border: "none", color: "#FFFFFF", borderRadius: "6px", padding: "10px 20px", fontWeight: "600", cursor: "pointer", fontSize: "0.8rem" }}
                >
                  Masukkan Keranjang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}