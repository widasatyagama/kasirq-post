import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    const payment = Number(body.amount);
    if (!Number.isFinite(payment) || payment <= 0) return NextResponse.json({ success: false, error: "Nominal pembayaran harus lebih besar dari nol." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_record_debt_payment", { p_debt_id: id, p_amount: payment });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("NOT_FOUND")) return NextResponse.json({ success: false, error: "Data piutang tidak ditemukan." }, { status: 404 });
      if (message.includes("CANCELLED")) return NextResponse.json({ success: false, error: "Piutang yang sudah dibatalkan tidak dapat menerima pembayaran." }, { status: 409 });
      if (message.includes("ALREADY_PAID")) return NextResponse.json({ success: false, error: "Piutang ini sudah lunas." }, { status: 409 });
      if (message.includes("OVERPAYMENT")) return NextResponse.json({ success: false, error: "Nominal melebihi sisa piutang." }, { status: 400 });
      if (message.includes("INVALID_PAYMENT")) return NextResponse.json({ success: false, error: "Nominal pembayaran tidak valid." }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PATCH debt failed", error);
    return NextResponse.json({ success: false, error: "Pembayaran gagal dicatat." }, { status: 500 });
  }
}
