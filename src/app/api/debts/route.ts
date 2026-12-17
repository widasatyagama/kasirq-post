import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const rows = await prisma.debt.findMany({ orderBy: { createdAt: "desc" } });
    const data = rows.map((debt) => ({
      ...debt,
      trxid: debt.trxId,
      customername: debt.customerName,
      amount: Number(debt.amount ?? 0),
      paidamount: Number(debt.paidAmount ?? 0),
      remainingamount: Number(debt.remainingAmount ?? 0),
      status: debt.status ?? "Belum Lunas",
    }));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET debts failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data piutang." }, { status: 500 });
  }
}
