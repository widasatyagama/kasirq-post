import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const data = await fetchAllPages((from, to) => supabase
      .from("tw_purchases")
      .select("*, supplier:tw_suppliers(*), items:tw_purchase_items(*, product:tw_products(*))")
      .order("created_at", { ascending: false })
      .range(from, to));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET purchases failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat pembelian dari database." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const body = await request.json();
    const rawItems = Array.isArray(body.items) ? body.items : [{ skuCode: body.skuCode ?? body.productId, quantity: body.quantity ?? body.qtyToAdd, unitCost: body.unitCost }];
    if (!rawItems.length) return NextResponse.json({ success: false, error: "Item barang masuk wajib diisi." }, { status: 400 });
    type PurchaseInputItem = { skuCode: string; quantity: number; unitCost: number | null };
    const items: PurchaseInputItem[] = rawItems.map((item: Record<string, unknown>): PurchaseInputItem => ({
      skuCode: String(item.skuCode ?? item.productId ?? "").trim(),
      quantity: Number(item.quantity ?? item.qty ?? item.qtyToAdd),
      unitCost: item.unitCost === undefined || item.unitCost === null || item.unitCost === "" ? null : Number(item.unitCost),
    }));
    if (items.some(item => !item.skuCode || !Number.isFinite(item.quantity) || item.quantity <= 0 || (item.unitCost !== null && (!Number.isFinite(item.unitCost) || item.unitCost < 0)))) {
      return NextResponse.json({ success: false, error: "SKU, jumlah barang, atau harga modal tidak valid." }, { status: 400 });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_create_purchase", {
      p_payload: {
        invoiceNumber: typeof body.invoiceNumber === "string" ? body.invoiceNumber.trim() : "",
        supplierId: typeof body.supplierId === "string" ? body.supplierId : null,
        paymentMethod: typeof body.paymentMethod === "string" ? body.paymentMethod : "TUNAI",
        dueDate: typeof body.dueDate === "string" ? body.dueDate : null,
        items,
      },
    });
    if (error) {
      const message = error.message || "";
      if (message.includes("DUE_DATE_REQUIRED")) return NextResponse.json({ success: false, error: "Pembelian tempo wajib memiliki tanggal jatuh tempo." }, { status: 400 });
      if (message.includes("SUPPLIER_REQUIRED_FOR_TEMPO")) return NextResponse.json({ success: false, error: "Pembelian tempo wajib memilih supplier." }, { status: 400 });
      if (message.includes("INVALID_PAYMENT_METHOD")) return NextResponse.json({ success: false, error: "Metode pembayaran supplier tidak valid." }, { status: 400 });
      if (message.includes("DUPLICATE_INVOICE")) return NextResponse.json({ success: false, error: "Nomor invoice pembelian sudah digunakan." }, { status: 409 });
      if (message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ success: false, error: "SKU belum terdaftar atau tidak aktif. Daftarkan SKU terlebih dahulu; stok belum berubah." }, { status: 404 });
      if (message.includes("SUPPLIER_NOT_FOUND")) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
      if (message.includes("PRODUCT_NOT_LINKED_TO_SUPPLIER")) return NextResponse.json({ success: false, error: "SKU belum dihubungkan dengan supplier yang dipilih. Atur hubungan barang pada modul Supplier terlebih dahulu." }, { status: 409 });
      if (message.includes("INVALID_ITEM") || message.includes("ITEMS_REQUIRED") || message.includes("INVALID_TOTAL")) return NextResponse.json({ success: false, error: "Data barang masuk tidak valid." }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("POST purchases failed", error);
    return NextResponse.json({ success: false, error: "Barang masuk gagal disimpan. Stok dan riwayat transaksi tidak berubah." }, { status: 500 });
  }
}
