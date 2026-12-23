import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseClient();
    const { data: supplier, error: supplierError } = await supabase.from("tw_suppliers").select("id").eq("id", id).maybeSingle();
    if (supplierError) throw supplierError;
    if (!supplier) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    const { data, error } = await supabase.from("tw_supplier_products").select("product_id").eq("supplier_id", id).order("product_id");
    if (error) throw error;
    return NextResponse.json({ success: true, data: (data ?? []).map(row => row.product_id) });
  } catch (error) {
    console.error("GET supplier products failed", error);
    return NextResponse.json({ success: false, error: "Gagal memuat hubungan barang supplier." }, { status: 500 });
  }
}

export async function PUT(request: Request, context: Context) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const body = await request.json();
    const productIds = Array.isArray(body.productIds) ? [...new Set(body.productIds.filter((value: unknown) => typeof value === "string" && value.trim()).map((value: string) => value.trim()))] : null;
    if (!productIds) return NextResponse.json({ success: false, error: "Daftar SKU tidak valid." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: supplier, error: supplierError } = await supabase.from("tw_suppliers").select("id").eq("id", id).maybeSingle();
    if (supplierError) throw supplierError;
    if (!supplier) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    const { error: saveError } = await supabase.rpc("kasirq_set_supplier_products", {
      p_supplier_id: id,
      p_product_ids: productIds,
    });
    if (saveError) {
      if (saveError.message.includes("PRODUCT_NOT_FOUND")) return NextResponse.json({ success: false, error: "Satu atau lebih SKU tidak ditemukan." }, { status: 400 });
      if (saveError.message.includes("SUPPLIER_NOT_FOUND")) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
      throw saveError;
    }
    return NextResponse.json({ success: true, data: productIds });
  } catch (error) {
    console.error("PUT supplier products failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan hubungan supplier dan barang." }, { status: 500 });
  }
}

export async function POST(request: Request, context: Context) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await context.params;
    const body = await request.json();
    const productId = typeof body.productId === "string" ? body.productId.trim() : "";
    if (!productId) return NextResponse.json({ success: false, error: "SKU wajib dipilih." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("tw_supplier_products").upsert({ supplier_id: id, product_id: productId }, { onConflict: "supplier_id,product_id", ignoreDuplicates: true });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST supplier product link failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghubungkan barang ke supplier." }, { status: 500 });
  }
}
