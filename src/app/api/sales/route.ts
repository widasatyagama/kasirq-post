import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const rows = await fetchAllPages((from, to) => supabase
      .from("tw_sales_history")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, to));

    const data = (rows ?? []).map((sale: any) => ({
      id: sale.id,
      invoiceNo: sale.id,
      date: sale.date,
      createdAt: sale.created_at,
      totalAmount: Number(sale.total ?? 0),
      total: Number(sale.total ?? 0),
      payAmount: Number(sale.pay ?? 0),
      pay: Number(sale.pay ?? 0),
      changeAmount: Number(sale.change ?? 0),
      change: Number(sale.change ?? 0),
      customerName: sale.customername ?? "Umum",
      customerId: sale.customer_id ?? null,
      paymentMethod: sale.paymentmethod ?? "Tunai",
      status: sale.status ?? "COMPLETED",
      items: Array.isArray(sale.items) ? sale.items : [],
    }));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET /api/sales failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat penjualan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") {
    return NextResponse.json(
      { success: false, error: "Preview sedang dalam mode hanya-baca. Transaksi tidak disimpan." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Format transaksi tidak valid." }, { status: 400 });
    }

    const rawItems = body.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return NextResponse.json({ success: false, error: "Item transaksi tidak boleh kosong." }, { status: 400 });
    }

    const invoiceNo =
      typeof body.id === "string" && body.id.trim() ? body.id.trim() :
      typeof body.invoiceNo === "string" && body.invoiceNo.trim() ? body.invoiceNo.trim() :
      `TRX-${crypto.randomUUID()}`;
    const paymentRaw = String(body.paymentMethod ?? body.status ?? "Tunai").toLowerCase();
    const paymentMethod = ["piutang", "bon"].includes(paymentRaw) ? "Piutang" :
      paymentRaw === "transfer" ? "Transfer" : "Tunai";
    const supabase = getSupabaseClient();
    let customerName = typeof body.customerName === "string" && body.customerName.trim()
      ? body.customerName.trim()
      : paymentMethod === "Piutang" ? "Pelanggan Bon" : "Umum / Tunai";
    let customerId: string | null = null;
    let customerPriceTier: "retail" | "wholesale" = "retail";
    if (typeof body.customerId === "string" && body.customerId.trim()) {
      const { data: customer, error: customerError } = await supabase.from("tw_customers").select("id,name,price_tier").eq("id", body.customerId.trim()).maybeSingle();
      if (customerError) throw customerError;
      if (!customer) return NextResponse.json({ success: false, error: "Pelanggan yang dipilih tidak ditemukan." }, { status: 400 });
      customerId = customer.id;
      customerName = customer.name;
      customerPriceTier = customer.price_tier === "wholesale" ? "wholesale" : "retail";
    }
    if (paymentMethod === "Piutang" && !customerId) {
      return NextResponse.json({ success: false, error: "Transaksi piutang wajib menggunakan pelanggan terdaftar." }, { status: 400 });
    }
    const pay = body.pay ?? body.payAmount ?? 0;

    const payload = {
      invoiceNo,
      customerName,
      customerId,
      paymentMethod,
      pay: Number(pay),
      total: body.total === undefined ? undefined : Number(body.total),
      date: new Date().toISOString(),
      items: rawItems.map((item: any) => ({
        skuCode: item?.skuCode ?? item?.productId ?? item?.id,
        qty: item?.qty ?? item?.quantity,
        priceMode: customerPriceTier,
      })),
    };

    if (!Number.isFinite(payload.pay) || payload.pay < 0 ||
        (payload.total !== undefined && (!Number.isFinite(payload.total) || payload.total < 0))) {
      return NextResponse.json({ success: false, error: "Nominal pembayaran atau total tidak valid." }, { status: 400 });
    }

    const { data, error } = await supabase.rpc("kasirq_create_sale", { p_payload: payload });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("DUPLICATE_INVOICE")) return NextResponse.json({ success: false, error: "Nomor transaksi sudah digunakan." }, { status: 409 });
      if (message.includes("INSUFFICIENT_STOCK")) return NextResponse.json({ success: false, error: "Stok tidak mencukupi. Periksa kembali stok produk." }, { status: 409 });
      if (message.includes("CUSTOMER_NOT_FOUND")) return NextResponse.json({ success: false, error: "Pelanggan yang dipilih tidak ditemukan." }, { status: 400 });
      if (message.includes("CUSTOMER_REQUIRED")) return NextResponse.json({ success: false, error: "Transaksi piutang wajib menggunakan pelanggan terdaftar." }, { status: 400 });
      if (message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ success: false, error: "Satu atau lebih SKU tidak ditemukan atau sudah nonaktif." }, { status: 409 });
      if (message.includes("TOTAL_MISMATCH")) return NextResponse.json({ success: false, error: "Harga atau total keranjang berubah. Muat ulang produk dan periksa transaksi." }, { status: 409 });
      if (message.includes("PAYMENT_INSUFFICIENT")) return NextResponse.json({ success: false, error: "Pembayaran belum mencukupi total transaksi." }, { status: 400 });
      if (message.includes("INVALID_PAYMENT")) return NextResponse.json({ success: false, error: "Nominal pembayaran awal tidak valid." }, { status: 400 });
      if (message.includes("INVALID_ITEM") || message.includes("INVALID_ITEMS") || message.includes("INVALID_INVOICE")) {
        return NextResponse.json({ success: false, error: "SKU, jumlah item, dan nomor transaksi harus valid." }, { status: 400 });
      }
      console.error("POST /api/sales RPC failed", error);
      throw error;
    }

    return NextResponse.json({ success: true, data: { ...data, customerId, customerName, priceTier: customerPriceTier } }, { status: 201 });
  } catch (error) {
    console.error("POST /api/sales failed", error);
    return NextResponse.json({ success: false, error: "Transaksi gagal. Periksa koneksi database dan coba kembali." }, { status: 500 });
  }
}
