import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "Nama pelanggan wajib diisi." }, { status: 400 });
    }
    const duplicate = await prisma.customer.findFirst({ where: { id: { not: id }, name: { equals: body.name.trim(), mode: "insensitive" } } });
    if (duplicate) return NextResponse.json({ error: "Nama pelanggan sudah digunakan." }, { status: 409 });
    const customer = await prisma.customer.update({
      where: { id },
      data: {
        name: body.name.trim(),
        phone: typeof body.phone === "string" ? body.phone.trim() || null : undefined,
        address: typeof body.address === "string" ? body.address.trim() || null : undefined,
      },
    });
    return NextResponse.json({ success: true, data: customer });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
    }
    console.error("PATCH customer failed", error);
    return NextResponse.json({ error: "Gagal memperbarui pelanggan." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
    const [salesCount, debtCount] = await Promise.all([
      prisma.sale.count({ where: { customerName: { equals: customer.name, mode: "insensitive" } } }),
      prisma.debt.count({ where: { customerName: { equals: customer.name, mode: "insensitive" } } }),
    ]);
    if (salesCount > 0 || debtCount > 0) {
      return NextResponse.json({ error: "Pelanggan memiliki riwayat transaksi/piutang. Data tidak dihapus agar histori tetap utuh." }, { status: 409 });
    }
    await prisma.customer.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE customer failed", error);
    return NextResponse.json({ error: "Gagal menghapus pelanggan." }, { status: 500 });
  }
}
