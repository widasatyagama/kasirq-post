import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Dashboard catalog is read from the same Supabase project as /api/products.
 * Sales and debts remain Prisma-backed until the PostgreSQL connection/schema
 * is aligned. Partial failures are reported explicitly; stale browser cache
 * is never substituted for current database values.
 */
export async function GET() {
  const [productResult, salesResult, debtResult] = await Promise.allSettled([
    getSupabaseClient()
      .from("tw_products")
      .select("*")
      .order("updated_at", { ascending: false }),
    prisma.sale.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.debt.findMany({ orderBy: { createdAt: "desc" } }),
  ]);

  const errors: Record<string, string> = {};
  let products: any[] = [];
  let sales: any[] = [];
  let debts: any[] = [];

  if (productResult.status === "fulfilled" && !productResult.value.error) {
    products = (productResult.value.data ?? []).map((p: any) => ({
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
  } else {
    errors.products = productResult.status === "rejected"
      ? "Katalog produk tidak dapat dihubungkan ke database."
      : "Database menolak permintaan katalog produk.";
  }

  if (salesResult.status === "fulfilled") {
    sales = salesResult.value.map((s) => ({
      ...s,
      customer_name: s.customerName,
      customerName: s.customerName,
      total: Number(s.total ?? 0),
      pay: Number(s.pay ?? 0),
      status: s.status ?? "Tunai",
    }));
  } else {
    errors.sales = "Data penjualan belum dapat dibaca dari koneksi transaksi.";
  }

  if (debtResult.status === "fulfilled") {
    debts = debtResult.value.map((d) => {
      const amount = Number(d.amount ?? 0);
      const paidamount = Number(d.paidAmount ?? 0);
      const remainingamount = d.remainingAmount == null
        ? Math.max(0, amount - paidamount)
        : Math.max(0, Number(d.remainingAmount));
      return {
        ...d,
        trxid: d.trxId,
        customername: d.customerName,
        amount,
        paidamount,
        remainingamount,
        remainingAmount: remainingamount,
      };
    });
  } else {
    errors.debts = "Data piutang belum dapat dibaca dari koneksi transaksi.";
  }

  if (errors.products) {
    return NextResponse.json(
      { success: false, error: errors.products, data: { products, sales, debts }, errors },
      { status: 503 }
    );
  }

  return NextResponse.json({
    success: true,
    partial: Object.keys(errors).length > 0,
    data: { products, sales, debts },
    errors,
  });
}
