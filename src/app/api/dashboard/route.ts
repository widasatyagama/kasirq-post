import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ReadResult<T> = { data: T[]; error: string | null };

async function readEntity<T>(
  label: string,
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<ReadResult<T>> {
  try {
    return { data: await fetchAllPages(query), error: null };
  } catch (error) {
    console.error(`Dashboard ${label} read failed`, error);
    return { data: [], error: `Data ${label} belum dapat dibaca dari database.` };
  }
}

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    // Each entity is isolated: a failure in one query must not erase valid data
    // from the other dashboard sections.
    const [productResult, salesResult, debtResult, financeResult] = await Promise.all([
      readEntity("produk", (from, to) => supabase
        .from("tw_products").select("*").eq("isactive", true)
        .order("updated_at", { ascending: false }).range(from, to)),
      readEntity("penjualan", (from, to) => supabase
        .from("tw_sales_history").select("*")
        .order("created_at", { ascending: false }).range(from, to)),
      readEntity("piutang", (from, to) => supabase
        .from("tw_debts").select("*")
        .order("created_at", { ascending: false }).range(from, to)),
      readEntity("keuangan", (from, to) => supabase
        .from("tw_finances").select("*")
        .order("created_at", { ascending: false }).range(from, to)),
    ]);

    const products = productResult.data.map((p: any) => ({
      id: p.skuCode ?? p.id,
      skuCode: p.skuCode ?? "",
      name: p.name ?? "Barang tanpa nama",
      category: p.category ?? "Umum",
      buyPrice: Number(p.buyPrice ?? p.buyprice ?? 0),
      stock: Number(p.stock ?? 0),
      unit: p.unit ?? "pcs",
    }));

    const sales = salesResult.data.map((s: any) => ({
      ...s,
      id: s.id,
      date: s.date ?? s.created_at ?? null,
      createdAt: s.created_at ?? null,
      customerName: s.customername ?? "Umum",
      paymentMethod: s.paymentmethod ?? s.status ?? "Tunai",
      total: Number(s.total ?? 0),
      pay: Number(s.pay ?? 0),
      change: Number(s.change ?? 0),
      status: s.status ?? s.paymentmethod ?? "Tunai",
      items: Array.isArray(s.items) ? s.items : [],
    }));

    const debts = debtResult.data.map((d: any) => {
      const amount = Number(d.amount ?? 0);
      const paidamount = Number(d.paidamount ?? 0);
      const remainingamount = d.remainingamount == null
        ? Math.max(0, amount - paidamount)
        : Math.max(0, Number(d.remainingamount));
      return { ...d, amount, paidamount, remainingamount, remainingAmount: remainingamount };
    });

    const finances = financeResult.data.map((f: any) => ({
      ...f,
      amount: Number(f.amount ?? 0),
      type: f.type ?? "",
      category: f.category ?? "",
    }));

    const errors = {
      products: productResult.error,
      sales: salesResult.error,
      debts: debtResult.error,
      finances: financeResult.error,
    };
    const available = Object.values(errors).filter(Boolean).length;
    return NextResponse.json({
      success: true,
      partial: available > 0,
      errors,
      data: { products, sales, debts, finances },
      entityStatus: {
        products: productResult.error ? "error" : "ok",
        sales: salesResult.error ? "error" : "ok",
        debts: debtResult.error ? "error" : "ok",
        finances: financeResult.error ? "error" : "ok",
      },
    });
  } catch (error) {
    console.error("GET dashboard failed", error);
    return NextResponse.json({
      success: false,
      error: "Dashboard gagal terhubung ke database KasirQ.",
      data: { products: [], sales: [], debts: [], finances: [] },
    }, { status: 500 });
  }
}
