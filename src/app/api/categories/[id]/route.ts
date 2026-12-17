import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "Nama kategori wajib diisi." }, { status: 400 });
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({ where: { id } });
      if (!existing) throw new Error("NOT_FOUND");
      const duplicate = await tx.category.findFirst({ where: { id: { not: id }, name: { equals: name, mode: "insensitive" } } });
      if (duplicate) throw new Error("DUPLICATE");
      const category = await tx.category.update({ where: { id }, data: { name } });
      await tx.product.updateMany({ where: { category: existing.name }, data: { category: name, updatedAt: new Date() } });
      return category;
    });
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "DUPLICATE") return NextResponse.json({ error: "Nama kategori sudah digunakan." }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "Nama kategori sudah digunakan." }, { status: 409 });
    console.error("PATCH category failed", error);
    return NextResponse.json({ error: "Gagal memperbarui kategori." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const category = await prisma.category.findUnique({ where: { id } });
    if (!category) return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 404 });
    const count = await prisma.product.count({ where: { category: category.name } });
    if (count > 0) return NextResponse.json({ error: "Kategori masih digunakan produk. Pindahkan produk terlebih dahulu." }, { status: 409 });
    await prisma.category.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE category failed", error);
    return NextResponse.json({ error: "Gagal menghapus kategori." }, { status: 500 });
  }
}
