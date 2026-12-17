import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const rows = await prisma.debt.findMany({ orderBy: { createdAt: "desc" } });
    const data = rows.map((debt) => {
      const amount = Number(debt.amount ?? 0);
      const paidamount = Number(debt.paidAmount ?? 0);
      const remainingamount = debt.remainingAmount == null
        ? Math.max(0, amount - paidamount)
        : Math.max(0, Number(debt.remainingAmount));
      return {
        ...debt,
        trxid: debt.trxId,
        customername: debt.customerName,
        amount,
        paidamount,
        remainingamount,
        remainingAmount: remainingamount,
        status: debt.status ?? (remainingamount <= 0 ? "Lunas" : "Belum Lunas"),
      };
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET debts failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data piutang." }, { status: 500 });
  }
}
