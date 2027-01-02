import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const data = await fetchAllPages((from, to) => supabase.from("tw_finances").select("*").order("created_at", { ascending: false }).range(from, to));
    return NextResponse.json({ success: true, data: data.map((item: any) => ({ ...item, amount: Number(item.amount ?? 0), sourceType: item.source_type, sourceId: item.source_id })) });
  } catch (error) {
    console.error("GET finance failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data keuangan dari database KasirQ." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const body = await request.json();
    const amount = Number(body.amount);
    const rawType = typeof body.type === "string" ? body.type.trim().toLowerCase() : "";
    const type = rawType === "masuk" || rawType === "pemasukan" ? "Masuk" : rawType === "keluar" || rawType === "pengeluaran" ? "Keluar" : "";
    if (!Number.isFinite(amount) || amount <= 0 || !type) return NextResponse.json({ success: false, error: "Jenis dan nominal transaksi keuangan tidak valid." }, { status: 400 });
    const id = `FIN-${crypto.randomUUID()}`;
    const record = { id, date: typeof body.date === "string" ? body.date : new Date().toISOString(), type, category: typeof body.category === "string" && body.category.trim() ? body.category.trim() : "Lainnya", amount, description: typeof body.description === "string" ? body.description.trim() : null, source_type: "MANUAL", source_id: id };
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from("tw_finances").insert(record).select("*").single();
    if (error) throw error;
    return NextResponse.json({ success: true, data: { ...data, sourceType: data.source_type, sourceId: data.source_id } }, { status: 201 });
  } catch (error) {
    console.error("POST finance failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan transaksi keuangan." }, { status: 500 });
  }
}
