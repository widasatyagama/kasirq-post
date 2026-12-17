import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [categories, productGroups] = await Promise.all([
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.product.groupBy({ by: ["category"], where: { category: { not: null }, isActive: { not: false } }, _count: { _all: true } }),
    ]);
    const counts = new Map(productGroups.map((item) => [item.category ?? "", item._count._all]));
    return NextResponse.json({
      success: true,
      data: categories.map((category) => ({ ...category, productCount: counts.get(category.name) ?? 0 })),
    });
  } catch (error) {
    console.error("GET categories failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil kategori." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ success: false, error: "Nama kategori wajib diisi." }, { status: 400 });
    const existing = await prisma.category.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (existing) return NextResponse.json({ success: true, data: existing, existing: true });
    const category = await prisma.category.create({ data: { id: crypto.randomUUID(), name } });
    return NextResponse.json({ success: true, data: category }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ success: false, error: "Kategori sudah tersedia." }, { status: 409 });
    }
    console.error("POST categories failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan kategori." }, { status: 500 });
  }
}
