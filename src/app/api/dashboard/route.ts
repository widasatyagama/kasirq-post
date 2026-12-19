import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const [productRows, salesRows, debtRows] = await Promise.all([
      fetchAllPages((from, to) => supabase.from("tw_products").select("*").eq("isactive", true).order("updated_at", { ascending: false }).range(from, to)),
      fetchAllPages((from, to) => supabase.from("tw_sales_history").select("*").order("created_at", { ascending: false }).range(from, to)),
      fetchAllPages((from, to) => supabase.from("tw_debts").select("*").order("created_at", { ascending: false }).range(from, to)),
    ]);
    const productResult = { data: productRows, error: null };
    const salesResult = { data: salesRows, error: null };
    const debtResult = { data: debtRows, error: null };

    const errors: Record<string, string> = {};
    if (productResult.error) errors.products = "Katalog produk belum dapat dibaca.";
    if (salesResult.error) errors.sales = "Data penjualan belum dapat dibaca.";
    if (debtResult.error) errors.debts = "Data piutang belum dapat dibaca.";

    const products = (productResult.data ?? []).map((p: any) => ({
      id: p.skuCode,
      skuCode: p.skuCode,
      sku: p.skuCode,
      name: p.name,
      category: p.category ?? "Umum",
      buyPrice: Number(p.buyPrice ?? 0),
      retailPrice: Number(p.retailPrice ?? 0),
      wholesalePrice: Number(p.wholesalePrice ?? 0),
      stock: Number(p.stock ?? 0),
      unit: p.unit ?? "kg",
      isActive: p.isactive !== false,
      status: p.status ?? "active",
      updated_at: p.updated_at,
    }));

    const sales = (salesResult.data ?? []).map((s: any) => ({
      ...s,
      customer_name: s.customername,
      customerName: s.customername,
      paymentMethod: s.paymentmethod,
      total: Number(s.total ?? 0),
      pay: Number(s.pay ?? 0),
      change: Number(s.change ?? 0),
      status: s.status ?? "Tunai",
    }));

    const debts = (debtResult.data ?? []).map((d: any) => {
      const amount = Number(d.amount ?? 0);
      const paidamount = Number(d.paidamount ?? 0);
      const remainingamount = d.remainingamount == null
        ? Math.max(0, amount - paidamount)
        : Math.max(0, Number(d.remainingamount));
      return {
        ...d,
        trxid: d.trxid,
        customername: d.customername,
        paidamount,
        amount,
        remainingamount,
        remainingAmount: remainingamount,
      };
    });

    if (errors.products) {
      return NextResponse.json({ success: false, error: errors.products, data: { products, sales, debts }, errors }, { status: 503 });
    }

    return NextResponse.json({
      success: true,
      partial: Object.keys(errors).length > 0,
      data: { products, sales, debts },
      errors,
    });
  } catch (error) {
    console.error("GET dashboard failed", error);
    return NextResponse.json({ success: false, error: "Dashboard gagal mengambil data dari database KasirQ." }, { status: 500 });
  }
}
