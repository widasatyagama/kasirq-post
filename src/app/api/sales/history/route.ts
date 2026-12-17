import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const rows = await prisma.sale.findMany({ orderBy: { createdAt: "desc" } });
    const data = rows.map((sale) => {
      const items = Array.isArray(sale.items) ? sale.items as Array<Record<string, unknown>> : [];
      return {
        id: sale.id,
        invoiceNo: sale.id,
        totalAmount: Number(sale.total ?? 0),
        payAmount: Number(sale.pay ?? 0),
        changeAmount: Number(sale.change ?? 0),
        customerName: sale.customerName ?? "Umum",
        paymentMethod: sale.paymentMethod ?? "Tunai",
        status: sale.status,
        createdAt: sale.date ?? sale.createdAt,
        customer: { name: sale.customerName ?? "Umum" },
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
