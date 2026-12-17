import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };
const VALID_TYPES = ["IN", "OUT", "ADJUSTMENT"] as const;

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!product) return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    const movements = await prisma.stockMovement.findMany({ where: { productId: id }, orderBy: { createdAt: "desc" } });
    return NextResponse.json({ movements });
  } catch (error) {
    console.error("GET stock movements failed", error);
    return NextResponse.json({ error: "Gagal mengambil riwayat stok." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (typeof body.type !== "string" || !VALID_TYPES.includes(body.type as (typeof VALID_TYPES)[number])) {
      return NextResponse.json({ error: "Jenis pergerakan stok tidak valid." }, { status: 400 });
    }
    const adjustment = body.type === "ADJUSTMENT";
    const amount = Number(adjustment ? body.targetStock : body.quantity);
    if (!Number.isFinite(amount) || amount < 0 || (!adjustment && amount === 0)) {
      return NextResponse.json({ error: "Jumlah atau target stok tidak valid." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ skuCode: string }>>`SELECT "skuCode" FROM "tw_products" WHERE "skuCode" = ${id} FOR UPDATE`;
      const product = await tx.product.findUnique({ where: { id } });
      if (!product) throw new Error("NOT_FOUND");
      const current = Number(product.stock ?? 0);
      const delta = body.type === "IN" ? amount : body.type === "OUT" ? -amount : amount - current;
      if (current + delta < 0) throw new Error("INSUFFICIENT_STOCK");
      if (delta === 0) throw new Error("NO_CHANGE");
      const updatedProduct = await tx.product.update({
        where: { id },
        data: { stock: { increment: delta }, updatedAt: new Date() },
      });
      const movement = await tx.stockMovement.create({
        data: {
          id: crypto.randomUUID(),
          productId: id,
          type: body.type,
          quantity: delta,
          note: typeof body.note === "string" ? body.note.trim() || null : null,
          sourceType: "MANUAL_STOCK_ADJUSTMENT",
          sourceId: id,
        },
      });
      return { product: updatedProduct, movement };
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "INSUFFICIENT_STOCK") return NextResponse.json({ error: "Stok tidak mencukupi." }, { status: 409 });
    if (error instanceof Error && error.message === "NO_CHANGE") return NextResponse.json({ error: "Stok tidak mengalami perubahan." }, { status: 400 });
    console.error("POST stock movement failed", error);
    return NextResponse.json({ error: "Gagal memperbarui stok." }, { status: 500 });
  }
}
