import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    const payment = Number(body.amount);
    if (!Number.isFinite(payment) || payment <= 0) {
      return NextResponse.json({ success: false, error: "Nominal pembayaran harus lebih besar dari nol." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const debt = await tx.debt.findUnique({ where: { id } });
      if (!debt) throw new Error("NOT_FOUND");
      const amount = Number(debt.amount ?? 0);
      const paid = Number(debt.paidAmount ?? 0);
      const remaining = Number(debt.remainingAmount ?? amount - paid);
      if (remaining <= 0) throw new Error("ALREADY_PAID");
      if (payment > remaining) throw new Error("OVERPAYMENT");
      const newPaid = Number((paid + payment).toFixed(2));
      const newRemaining = Number((remaining - payment).toFixed(2));
      const result = await tx.debt.update({
        where: { id },
        data: {
          paidAmount: newPaid,
          remainingAmount: newRemaining,
          status: newRemaining <= 0 ? "Terbayar" : "Belum Lunas",
        },
      });
      await tx.finance.create({
        data: {
          id: `INC-${crypto.randomUUID()}`,
          date: new Date().toISOString(),
          type: "Masuk",
          category: "Pelunasan Piutang / Bon",
          description: `Pelunasan bon dari ${debt.customerName ?? "Pelanggan"} (Trx: ${debt.trxId ?? id})`,
          amount: payment,
        },
      });
      return result;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ success: false, error: "Data piutang tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "ALREADY_PAID") return NextResponse.json({ success: false, error: "Piutang ini sudah lunas." }, { status: 409 });
    if (error instanceof Error && error.message === "OVERPAYMENT") return NextResponse.json({ success: false, error: "Nominal melebihi sisa piutang." }, { status: 400 });
    console.error("PATCH debt failed", error);
    return NextResponse.json({ success: false, error: "Pembayaran gagal dicatat." }, { status: 500 });
  }
}
