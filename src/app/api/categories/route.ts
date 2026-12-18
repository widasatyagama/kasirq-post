import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const [categoryRows, productRows] = await Promise.all([
      fetchAllPages((from, to) => supabase.from("tw_categories").select("*").order("name", { ascending: true }).range(from, to)),
      fetchAllPages((from, to) => supabase.from("tw_products").select("category").eq("isactive", true).range(from, to)),
    ]);
    const categoryResult = { data: categoryRows, error: null };
    const productResult = { data: productRows, error: null };
    const counts = new Map<string, number>();
    for (const product of productResult.data ?? []) {
      const name = String(product.category ?? "");
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return NextResponse.json({ success: true, data: (categoryResult.data ?? []).map((category: any) => ({ ...category, productCount: counts.get(category.name) ?? 0 })) });
  } catch (error) {
    console.error("GET categories failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil kategori dari database KasirQ." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama kategori wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: existing, error: findError } = await supabase.from("tw_categories").select("*").ilike("name", name).limit(1).maybeSingle();
    if (findError) throw findError;
    if (existing) return NextResponse.json({ success: true, data: existing, existing: true });
    const { data, error } = await supabase.from("tw_categories").insert({ id: crypto.randomUUID(), name }).select("*").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ success: false, error: "Kategori sudah tersedia." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("POST categories failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan kategori." }, { status: 500 });
  }
}
