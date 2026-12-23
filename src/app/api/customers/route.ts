import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const data = await fetchAllPages((from, to) => supabase.from("tw_customers").select("*").order("created_at", { ascending: false }).range(from, to));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET customers failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data pelanggan dari database KasirQ." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama pelanggan wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: existing, error: findError } = await supabase.from("tw_customers").select("*").ilike("name", name).limit(1).maybeSingle();
    if (findError) throw findError;
    if (existing) return NextResponse.json({ success: true, data: existing, existing: true });
    const priceTier = body.priceTier === "wholesale" ? "wholesale" : "retail";
    const record = { id: `CUST-${crypto.randomUUID()}`, name, price_tier: priceTier, phone: typeof body.phone === "string" ? body.phone.trim() : null, address: typeof body.address === "string" ? body.address.trim() : null };
    const { data, error } = await supabase.from("tw_customers").insert(record).select("*").single();
    if (error) throw error;
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("POST customers failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan pelanggan." }, { status: 500 });
  }
}
