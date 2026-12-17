import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const sale = await prisma.sale.findUnique({ where: { id } });
    if (!sale) return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ sale });
  } catch (error) {
    console.error("GET sale detail failed", error);
    return NextResponse.json({ error: "Gagal mengambil detail transaksi." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (body.status !== "CANCELLED") {
      return NextResponse.json({ error: "Status yang diizinkan hanya CANCELLED." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "tw_sales_history" WHERE "id" = ${id} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id } });
      if (!sale) throw new Error("NOT_FOUND");
      if (sale.status === "CANCELLED") throw new Error("ALREADY_CANCELLED");
      const items = Array.isArray(sale.items) ? sale.items as Array<Record<string, unknown>> : [];
      for (const item of items) {
        const skuCode = String(item.skuCode ?? item.productId ?? item.id ?? "");
        const quantity = Number(item.qty ?? item.quantity ?? 0);
        if (!skuCode || !Number.isFinite(quantity) || quantity <= 0) throw new Error("INVALID_HISTORY");
        await tx.product.update({
          where: { id: skuCode },
          data: { stock: { increment: quantity }, updatedAt: new Date() },
        });
        await tx.stockMovement.create({
          data: {
            id: crypto.randomUUID(),
            productId: skuCode,
            type: "IN",
            quantity,
            note: `Pembatalan penjualan ${sale.id}`,
            sourceType: "SALE_REVERSAL",
            sourceId: sale.id,
          },
        });
      }

      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "tw_debts" WHERE "trxid" = ${sale.id} FOR UPDATE`;
      const debt = await tx.debt.findFirst({ where: { trxId: sale.id } });
      const isLegacyDebtSale = sale.paymentMethod === "Piutang" || sale.status === "Bon";
      const paidToReverse = debt
        ? Number(debt.paidAmount ?? 0)
        : isLegacyDebtSale ? Number(sale.pay ?? 0) : Number(sale.total ?? 0);
      if (debt) {
        await tx.debt.update({
          where: { id: debt.id },
          data: { status: "Dibatalkan", remainingAmount: 0 },
        });
      }
      if (paidToReverse > 0) {
        await tx.finance.create({
          data: {
            id: `REV-${crypto.randomUUID()}`,
            date: new Date().toISOString(),
            type: "Keluar",
            category: "Pembatalan Penjualan",
            amount: paidToReverse,
            description: `Pengembalian pembayaran transaksi ${sale.id}`,
            sourceType: "SALE_REVERSAL",
            sourceId: sale.id,
          },
        });
      }
      return tx.sale.update({ where: { id }, data: { status: "CANCELLED" } });
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "ALREADY_CANCELLED") return NextResponse.json({ error: "Transaksi sudah dibatalkan." }, { status: 409 });
    if (error instanceof Error && error.message === "INVALID_HISTORY") return NextResponse.json({ error: "Detail item transaksi lama tidak lengkap; stok tidak diubah." }, { status: 409 });
    console.error("PATCH sale cancellation failed", error);
    return NextResponse.json({ error: "Pembatalan gagal. Stok dan buku keuangan tidak diubah." }, { status: 500 });
  }
}
