import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("tw_purchases")
      .select("*, supplier:tw_suppliers(*), items:tw_purchase_items(*, product:tw_products(*))")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ success: false, error: "Transaksi pembelian tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ success: true, purchase: data });
  } catch (error) {
    console.error("GET purchase detail failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil detail pembelian dari database KasirQ." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (body.status !== "CANCELLED") return NextResponse.json({ success: false, error: "Status yang diizinkan hanya CANCELLED." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_cancel_purchase", { p_purchase_id: id });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("PURCHASE_NOT_FOUND")) return NextResponse.json({ success: false, error: "Transaksi pembelian tidak ditemukan." }, { status: 404 });
      if (message.includes("PURCHASE_ALREADY_CANCELLED")) return NextResponse.json({ success: false, error: "Transaksi pembelian sudah dibatalkan." }, { status: 409 });
      if (message.includes("INSUFFICIENT_STOCK")) return NextResponse.json({ success: false, error: "Pembelian tidak dapat dibatalkan karena stok barang sudah tidak mencukupi." }, { status: 409 });
      if (message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ success: false, error: "Produk pada riwayat pembelian tidak ditemukan; pembatalan dihentikan." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ success: true, purchase: data });
  } catch (error) {
    console.error("PATCH purchase cancellation failed", error);
    return NextResponse.json({ success: false, error: "Gagal membatalkan transaksi pembelian. Stok dan keuangan tidak berubah." }, { status: 500 });
  }
}
