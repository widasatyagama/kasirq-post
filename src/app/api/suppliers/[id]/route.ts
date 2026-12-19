import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim())) return NextResponse.json({ success: false, error: "Nama supplier tidak boleh kosong." }, { status: 400 });
    if ((body.phone !== undefined && body.phone !== null && typeof body.phone !== "string") || (body.address !== undefined && body.address !== null && typeof body.address !== "string")) return NextResponse.json({ success: false, error: "Nomor telepon atau alamat tidak valid." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: existing, error: readError } = await supabase.from("tw_suppliers").select("*").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!existing) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    if (typeof body.name === "string") {
      const { data: duplicate, error: duplicateError } = await supabase.from("tw_suppliers").select("id").ilike("name", body.name.trim()).neq("id", id).limit(1).maybeSingle();
      if (duplicateError) throw duplicateError;
      if (duplicate) return NextResponse.json({ success: false, error: "Nama supplier sudah digunakan." }, { status: 409 });
    }
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch.name = body.name.trim();
    if (body.phone !== undefined) patch.phone = body.phone?.trim() || null;
    if (body.address !== undefined) { patch.address = body.address?.trim() || null; patch.contact = patch.address; }
    const { data, error } = await supabase.from("tw_suppliers").update(patch).eq("id", id).select("*").single();
    if (error) throw error;
    return NextResponse.json({ success: true, supplier: data });
  } catch (error) {
    console.error("PATCH supplier failed", error);
    return NextResponse.json({ success: false, error: "Gagal memperbarui supplier." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const supabase = getSupabaseClient();
    const { data: supplier, error: readError } = await supabase.from("tw_suppliers").select("id").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!supplier) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    const { count, error: countError } = await supabase.from("tw_purchases").select("id", { count: "exact", head: true }).eq("supplier_id", id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) return NextResponse.json({ success: false, error: "Supplier tidak bisa dihapus karena sudah memiliki transaksi pembelian." }, { status: 409 });
    const { error } = await supabase.from("tw_suppliers").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ success: true, message: "Supplier berhasil dihapus." });
  } catch (error) {
    console.error("DELETE supplier failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghapus supplier." }, { status: 500 });
  }
}
