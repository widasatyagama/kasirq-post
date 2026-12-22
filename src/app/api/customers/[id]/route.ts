import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama pelanggan wajib diisi." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: existing, error: readError } = await supabase.from("tw_customers").select("*").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!existing) return NextResponse.json({ success: false, error: "Pelanggan tidak ditemukan." }, { status: 404 });
    const { data: duplicate, error: duplicateError } = await supabase.from("tw_customers").select("id").ilike("name", name).neq("id", id).limit(1).maybeSingle();
    if (duplicateError) throw duplicateError;
    if (duplicate) return NextResponse.json({ success: false, error: "Nama pelanggan sudah digunakan." }, { status: 409 });
    const { data, error } = await supabase.from("tw_customers").update({
      name,
      phone: typeof body.phone === "string" ? body.phone.trim() || null : existing.phone,
      address: typeof body.address === "string" ? body.address.trim() || null : existing.address,
      price_tier: body.priceTier === "wholesale" ? "wholesale" : body.priceTier === "retail" ? "retail" : existing.price_tier || "retail",
    }).eq("id", id).select("*").single();
    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PATCH customer failed", error);
    return NextResponse.json({ success: false, error: "Gagal memperbarui pelanggan." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  try {
    const { id } = await params;
    const supabase = getSupabaseClient();
    const { data: customer, error: readError } = await supabase.from("tw_customers").select("id,name").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!customer) return NextResponse.json({ success: false, error: "Pelanggan tidak ditemukan." }, { status: 404 });
    const [sales, debts] = await Promise.all([
      supabase.from("tw_sales_history").select("id", { count: "exact", head: true })
        .or(`customer_id.eq.${id},customername.ilike.${customer.name.replace(/[%_]/g, "\\    const [sales, debts] = await Promise.all([
      supabase.from("tw_sales_history").select("id", { count: "exact", head: true }).ilike("customername", customer.name),
      supabase.from("tw_debts").select("id", { count: "exact", head: true }).ilike("customername", customer.name),
    ]);")}`),
      supabase.from("tw_debts").select("id", { count: "exact", head: true })
        .ilike("customername", customer.name),
    ]);
    if (sales.error) throw sales.error;
    if (debts.error) throw debts.error;
    if ((sales.count ?? 0) > 0 || (debts.count ?? 0) > 0) return NextResponse.json({ success: false, error: "Pelanggan memiliki riwayat transaksi/piutang. Data tidak dihapus agar histori tetap utuh." }, { status: 409 });
    const { error } = await supabase.from("tw_customers").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE customer failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghapus pelanggan." }, { status: 500 });
  }
}
