import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const data = await prisma.supplier.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ success: true, data: data.map((supplier) => ({ ...supplier, contact: supplier.contact ?? supplier.address ?? "-" })) });
  } catch (error) {
    console.error("GET suppliers failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data supplier." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama supplier wajib diisi." }, { status: 400 });
    const existing = await prisma.supplier.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (existing) return NextResponse.json({ success: true, data: existing, existing: true });
    const supplier = await prisma.supplier.create({
      data: {
        id: `SUP-${crypto.randomUUID()}`,
        name,
        contact: typeof body.address === "string" ? body.address.trim() : null,
        phone: typeof body.phone === "string" ? body.phone.trim() : null,
        address: typeof body.address === "string" ? body.address.trim() : null,
      },
    });
    return NextResponse.json({ success: true, data: supplier }, { status: 201 });
  } catch (error) {
    console.error("POST suppliers failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan supplier." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, error: "ID supplier wajib diisi." }, { status: 400 });
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    const purchaseCount = await prisma.purchase.count({ where: { supplierId: id } });
    if (purchaseCount > 0) return NextResponse.json({ success: false, error: "Supplier memiliki riwayat pembelian dan tidak dapat dihapus." }, { status: 409 });
    await prisma.supplier.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE supplier failed", error);
    return NextResponse.json({ success: false, error: "Gagal menghapus supplier." }, { status: 500 });
  }
}
