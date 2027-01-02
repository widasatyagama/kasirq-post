import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const rows = await fetchAllPages((from, to) => supabase.from("tw_sales_history").select("*").order("created_at", { ascending: false }).range(from, to));
    const data = (rows ?? []).map((sale: any) => {
      const items = Array.isArray(sale.items) ? sale.items as Array<Record<string, unknown>> : [];
      return {
        id: sale.id,
        invoiceNo: sale.id,
        totalAmount: Number(sale.total ?? 0),
        payAmount: Number(sale.pay ?? 0),
        changeAmount: Number(sale.change ?? 0),
        customerName: sale.customername ?? "Umum",
        paymentMethod: sale.paymentmethod ?? "Tunai",
        status: sale.status,
        createdAt: sale.date ?? sale.created_at,
        customer: { name: sale.customername ?? "Umum" },
        items: items.map((item) => ({
          qty: Number(item.qty ?? item.quantity ?? 0),
          price: Number(item.sellPrice ?? item.price ?? 0),
          subtotal: Number(item.subtotal ?? 0),
          product: { name: String(item.name ?? "Barang") },
        })),
      };
    });
    return NextResponse.json({
      success: true,
      data,
      summary: {
        totalTransactions: data.filter((sale) => sale.status !== "CANCELLED").length,
        totalRevenue: data.filter((sale) => sale.status !== "CANCELLED").reduce((sum, sale) => sum + sale.totalAmount, 0),
      },
    });
  } catch (error) {
    console.error("GET sales history failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat penjualan." }, { status: 500 });
  }
}
