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

// Cancellation is intentionally blocked until payment reversals and debt settlement
// workflows are fully reconciled. Never restore stock without reversing the ledger.
export async function PATCH(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const sale = await prisma.sale.findUnique({ where: { id } });
  if (!sale) return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
  return NextResponse.json({
    error: "Pembatalan transaksi dinonaktifkan sementara agar stok dan buku keuangan tidak menjadi tidak sinkron.",
  }, { status: 409 });
}
