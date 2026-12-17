import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const data = await prisma.finance.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ success: true, data: data.map((item) => ({ ...item, amount: Number(item.amount ?? 0) })) });
  } catch (error) {
    console.error("GET finance failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data keuangan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const amount = Number(body.amount);
    const rawType = typeof body.type === "string" ? body.type.trim().toLowerCase() : "";
    const type = rawType === "masuk" || rawType === "pemasukan" ? "Masuk" : rawType === "keluar" || rawType === "pengeluaran" ? "Keluar" : "";
    if (!Number.isFinite(amount) || amount <= 0 || !type) {
      return NextResponse.json({ success: false, error: "Jenis dan nominal transaksi keuangan tidak valid." }, { status: 400 });
    }
    const id = `FIN-${crypto.randomUUID()}`;
    const record = await prisma.finance.create({
      data: {
        id,
        sourceType: "MANUAL",
        sourceId: id,
        date: typeof body.date === "string" ? body.date : new Date().toISOString(),
        type,
        category: typeof body.category === "string" ? body.category : "Lainnya",
        amount,
        description: typeof body.description === "string" ? body.description : null,
      },
    });
    return NextResponse.json({ success: true, data: record }, { status: 201 });
  } catch (error) {
    console.error("POST finance failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan transaksi keuangan." }, { status: 500 });
  }
}
