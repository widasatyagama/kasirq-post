import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const supabase = getSupabaseClient();
    const { data: sale, error } = await supabase.from("tw_sales_history").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!sale) return NextResponse.json({ success: false, error: "Transaksi tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ success: true, sale });
  } catch (error) {
    console.error("GET sale detail failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil detail transaksi." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") {
    return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  }
  try {
    const { id } = await params;
    const body = await request.json();
    if (body.status !== "CANCELLED") {
      return NextResponse.json({ success: false, error: "Status yang diizinkan hanya CANCELLED." }, { status: 400 });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_cancel_sale", { p_sale_id: id });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("NOT_FOUND")) return NextResponse.json({ success: false, error: "Transaksi tidak ditemukan." }, { status: 404 });
      if (message.includes("ALREADY_CANCELLED")) return NextResponse.json({ success: false, error: "Transaksi sudah dibatalkan." }, { status: 409 });
      if (message.includes("INVALID_HISTORY")) return NextResponse.json({ success: false, error: "Detail item transaksi tidak lengkap; stok tidak diubah." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PATCH sale cancellation failed", error);
    return NextResponse.json({ success: false, error: "Pembatalan gagal. Stok dan buku keuangan tidak diubah." }, { status: 500 });
  }
}
