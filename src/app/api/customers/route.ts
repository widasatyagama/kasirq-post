import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const customers = await prisma.customer.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ success: true, data: customers });
  } catch (error) {
    console.error("GET customers failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data pelanggan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama pelanggan wajib diisi." }, { status: 400 });
    const phone = typeof body.phone === "string" ? body.phone.trim() : null;
    const address = typeof body.address === "string" ? body.address.trim() : null;
    const existing = await prisma.customer.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (existing) return NextResponse.json({ success: true, data: existing, existing: true });
    const customer = await prisma.customer.create({ data: { id: `CUST-${crypto.randomUUID()}`, name, phone, address } });
    return NextResponse.json({ success: true, data: customer }, { status: 201 });
  } catch (error) {
    console.error("POST customers failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan pelanggan." }, { status: 500 });
  }
}
