import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const data = await fetchAllPages((from, to) => supabase.from("tw_suppliers").select("*").order("created_at", { ascending: false }).range(from, to));
    return NextResponse.json({ success: true, data: data.map((supplier: any) => ({ ...supplier, contact: supplier.contact ?? supplier.address ?? "-" })) });
  } catch (error) {
    console.error("GET suppliers failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data supplier dari database KasirQ." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama supplier wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: existing, error: findError } = await supabase.from("tw_suppliers").select("*").ilike("name", name).limit(1).maybeSingle();
    if (findError) throw findError;
    if (existing) return NextResponse.json({ success: true, data: { ...existing, contact: existing.contact ?? existing.address ?? "-" }, existing: true });
    const address = typeof body.address === "string" ? body.address.trim() : null;
    const record = { id: `SUP-${crypto.randomUUID()}`, name, contact: address, phone: typeof body.phone === "string" ? body.phone.trim() : null, address };
    const { data, error } = await supabase.from("tw_suppliers").insert(record).select("*").single();
    if (error) throw error;
    return NextResponse.json({ success: true, data: { ...data, contact: data.contact ?? data.address ?? "-" } }, { status: 201 });
  } catch (error) {
    console.error("POST suppliers failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan supplier." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, error: "ID supplier wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: supplier, error: readError } = await supabase.from("tw_suppliers").select("id").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!supplier) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    const { count, error: countError } = await supabase.from("tw_purchases").select("id", { count: "exact", head: true }).eq("supplier_id", id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) return NextResponse.json({ success: false, error: "Supplier memiliki riwayat pembelian dan tidak dapat dihapus." }, { status: 409 });
    const { error } = await supabase.from("tw_suppliers").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE supplier failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghapus supplier." }, { status: 500 });
  }
}
