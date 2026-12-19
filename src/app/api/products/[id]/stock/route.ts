import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";
type RouteContext = { params: Promise<{ id: string }> };
const VALID_TYPES = ["IN", "OUT", "ADJUSTMENT"] as const;

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const supabase = getSupabaseClient();
    const { data: product, error: productError } = await supabase.from("tw_products").select("skuCode").eq("skuCode", id).maybeSingle();
    if (productError) throw productError;
    if (!product) return NextResponse.json({ success: false, error: "Produk tidak ditemukan." }, { status: 404 });
    const movements = await fetchAllPages((from, to) => supabase.from("tw_stock_movements").select("*").eq("product_id", id).order("created_at", { ascending: false }).range(from, to));
    return NextResponse.json({ success: true, movements });
  } catch (error) {
    console.error("GET stock movements failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat stok dari database KasirQ." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.type !== "string" || !VALID_TYPES.includes(body.type as (typeof VALID_TYPES)[number])) return NextResponse.json({ success: false, error: "Jenis pergerakan stok tidak valid." }, { status: 400 });
    const adjustment = body.type === "ADJUSTMENT";
    const amount = Number(adjustment ? body.targetStock : body.quantity);
    if (!Number.isFinite(amount) || amount < 0 || (!adjustment && amount === 0)) return NextResponse.json({ success: false, error: "Jumlah atau target stok tidak valid." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_record_stock_movement", { p_sku: id, p_type: body.type, p_amount: amount, p_note: typeof body.note === "string" ? body.note.trim() : null });
    if (error) {
      if (error.message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ success: false, error: "Produk tidak ditemukan." }, { status: 404 });
      if (error.message.includes("INSUFFICIENT_STOCK")) return NextResponse.json({ success: false, error: "Stok tidak mencukupi." }, { status: 409 });
      if (error.message.includes("NO_CHANGE")) return NextResponse.json({ success: false, error: "Stok tidak mengalami perubahan." }, { status: 400 });
      if (error.message.includes("INVALID_MOVEMENT")) return NextResponse.json({ success: false, error: "Jenis pergerakan stok atau jumlah tidak valid." }, { status: 400 });
      throw error;
    }
    return NextResponse.json(data);
  } catch (error) {
    console.error("POST stock movement failed", error);
    return NextResponse.json({ success: false, error: "Gagal memperbarui stok." }, { status: 500 });
  }
}
