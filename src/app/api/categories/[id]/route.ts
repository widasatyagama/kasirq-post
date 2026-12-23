import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama kategori wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_rename_category", { p_id: id, p_name: name });
    if (error) {
      if (error.message.includes("NOT_FOUND")) return NextResponse.json({ success: false, error: "Kategori tidak ditemukan." }, { status: 404 });
      if (error.message.includes("DUPLICATE")) return NextResponse.json({ success: false, error: "Nama kategori sudah digunakan." }, { status: 409 });
      if (error.message.includes("INVALID_NAME")) return NextResponse.json({ success: false, error: "Nama kategori wajib diisi." }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PATCH category failed", error);
    return NextResponse.json({ success: false, error: "Gagal memperbarui kategori." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("kasirq_delete_category", { p_id: id });
    if (error) {
      if (error.message.includes("NOT_FOUND")) return NextResponse.json({ success: false, error: "Kategori tidak ditemukan." }, { status: 404 });
      if (error.message.includes("IN_USE")) return NextResponse.json({ success: false, error: "Kategori masih digunakan produk. Pindahkan produk terlebih dahulu." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE category failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghapus kategori." }, { status: 500 });
  }
}
