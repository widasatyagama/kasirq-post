import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return NextResponse.json({ success: false, error: "Produk tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ success: true, data: product });
  } catch (error) {
    console.error("GET product failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil produk." }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (body.skuCode !== undefined && String(body.skuCode).trim() !== id) {
      return NextResponse.json({ success: false, error: "SKU produk yang sudah tersimpan tidak boleh diganti melalui edit biasa." }, { status: 409 });
    }

    const numeric = (value: unknown, fallback: number) => {
      if (value === undefined) return fallback;
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : NaN;
    };

    const product = await prisma.$transaction(async (tx) => {
      // Lock the SKU row so concurrent checkouts cannot be overwritten by an edit form's stale stock value.
      await tx.$queryRaw<Array<{ skuCode: string }>>`SELECT "skuCode" FROM "tw_products" WHERE "skuCode" = ${id} FOR UPDATE`;
      const current = await tx.product.findUnique({ where: { id } });
      if (!current) throw new Error("NOT_FOUND");

      const buyPrice = numeric(body.buyPrice ?? body.costPrice, Number(current.buyPrice ?? 0));
      const retailPrice = numeric(body.retailPrice ?? body.price, Number(current.retailPrice ?? 0));
      const wholesalePrice = numeric(body.wholesalePrice, Number(current.wholesalePrice ?? 0));
      const currentStock = Number(current.stock ?? 0);
      const hasStockUpdate = body.stock !== undefined;
      const expectedStock = numeric(body.expectedStock, NaN);
      if (hasStockUpdate && (!Number.isFinite(expectedStock) || Math.abs(expectedStock - currentStock) > 0.0001)) {
        throw new Error("STALE_STOCK");
      }
      const stock = hasStockUpdate ? numeric(body.stock, currentStock) : currentStock;
      if ([buyPrice, retailPrice, wholesalePrice, stock].some((value) => !Number.isFinite(value))) {
        throw new Error("INVALID_NUMERIC");
      }

      const delta = Number((stock - Number(current.stock ?? 0)).toFixed(4));
      const updated = await tx.product.update({
        where: { id },
        data: {
          ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim() } : {}),
          ...(typeof body.category === "string" ? { category: body.category.trim() || "Umum" } : {}),
          buyPrice, retailPrice, wholesalePrice, stock,
          ...(typeof body.unit === "string" && body.unit.trim() ? { unit: body.unit.trim() } : {}),
          updatedAt: new Date(),
        },
      });
      if (delta !== 0) {
        await tx.stockMovement.create({
          data: {
            id: crypto.randomUUID(),
            productId: id,
            type: "ADJUSTMENT",
            quantity: delta,
            note: "Penyesuaian stok melalui edit produk",
            sourceType: "STOCK_ADJUSTMENT",
            sourceId: id,
          },
        });
      }
      return updated;
    });
    return NextResponse.json({ success: true, data: product });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ success: false, error: "Produk tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "INVALID_NUMERIC") return NextResponse.json({ success: false, error: "Harga dan stok harus angka nol atau lebih." }, { status: 400 });
    if (error instanceof Error && error.message === "STALE_STOCK") return NextResponse.json({ success: false, error: "Stok telah berubah sejak produk dibuka. Muat ulang data sebelum menyimpan penyesuaian stok." }, { status: 409 });
    console.error("PUT product failed", error);
    return NextResponse.json({ success: false, error: "Gagal memperbarui produk." }, { status: 500 });
  }
}

// Keep product history and SKU references intact: deletion is an archive operation.
export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const product = await prisma.product.update({
      where: { id },
      data: { isActive: false, status: "archived", updatedAt: new Date() },
    });
    return NextResponse.json({ success: true, data: product, message: "Produk diarsipkan; SKU dan riwayat tetap tersimpan." });
  } catch (error) {
    console.error("DELETE product failed", error);
    return NextResponse.json({ success: false, error: "Produk tidak ditemukan atau gagal diarsipkan." }, { status: 404 });
  }
}
