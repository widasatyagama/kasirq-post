import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [products, sales, debts] = await Promise.all([
      prisma.product.findMany({ where: { isActive: { not: false } }, orderBy: { updatedAt: "desc" } }),
      prisma.sale.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.debt.findMany({ orderBy: { createdAt: "desc" } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        products: products.map((p) => ({ ...p, skuCode: p.id, buyPrice: Number(p.buyPrice ?? 0), retailPrice: Number(p.retailPrice ?? 0), stock: Number(p.stock ?? 0) })),
        sales: sales.map((s) => ({ ...s, customer_name: s.customerName, customerName: s.customerName, total: Number(s.total ?? 0), pay: Number(s.pay ?? 0), status: s.status ?? "Tunai" })),
        debts: debts.map((d) => {
          const amount = Number(d.amount ?? 0);
          const paidamount = Number(d.paidAmount ?? 0);
          const remainingamount = d.remainingAmount == null ? Math.max(0, amount - paidamount) : Math.max(0, Number(d.remainingAmount));
          return { ...d, trxid: d.trxId, customername: d.customerName, amount, paidamount, remainingamount, remainingAmount: remainingamount };
        }),
      },
    });
  } catch (error) {
    console.error("GET dashboard data failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data dashboard." }, { status: 500 });
  }
}
