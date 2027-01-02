import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const body = await request.json();
    const amount = Number(body.amount);
    const paymentMethod = String(body.paymentMethod ?? "TUNAI").toUpperCase();
    if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ success: false, error: "Nominal pembayaran harus lebih dari nol." }, { status: 400 });
    if (!["TUNAI", "TRANSFER"].includes(paymentMethod)) return NextResponse.json({ success: false, error: "Metode pembayaran supplier tidak valid." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_record_supplier_payment", {
      p_purchase_id: id,
      p_amount: amount,
      p_payment_method: paymentMethod,
      p_note: typeof body.note === "string" ? body.note : null,
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("PURCHASE_NOT_FOUND")) return NextResponse.json({ success: false, error: "Pembelian tidak ditemukan." }, { status: 404 });
      if (message.includes("PURCHASE_CANCELLED")) return NextResponse.json({ success: false, error: "Pembelian sudah dibatalkan." }, { status: 409 });
      if (message.includes("PURCHASE_ALREADY_PAID")) return NextResponse.json({ success: false, error: "Hutang supplier sudah lunas." }, { status: 409 });
      if (message.includes("PAYMENT_EXCEEDS_REMAINING")) return NextResponse.json({ success: false, error: "Pembayaran melebihi sisa hutang supplier." }, { status: 400 });
      if (message.includes("INVALID_PAYMENT")) return NextResponse.json({ success: false, error: "Nominal pembayaran tidak valid." }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("POST supplier payment failed", error);
    return NextResponse.json({ success: false, error: "Pembayaran supplier gagal dicatat." }, { status: 500 });
  }
}
