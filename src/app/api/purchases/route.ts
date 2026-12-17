import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type PurchaseInput = { productId?: string; skuCode?: string; quantity?: number; qty?: number; qtyToAdd?: number; unitCost?: number };

export async function GET() {
  try {
    const data = await prisma.purchase.findMany({
      include: { supplier: true, items: { include: { product: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET purchases failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat pembelian." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawItems: PurchaseInput[] = Array.isArray(body.items)
      ? body.items
      : [{ productId: body.productId, qtyToAdd: body.qtyToAdd, unitCost: body.unitCost }];
    if (rawItems.length === 0) return NextResponse.json({ success: false, error: "Item pembelian wajib diisi." }, { status: 400 });

    const items = rawItems.map((item) => {
      const productId = String(item.skuCode ?? item.productId ?? "").trim();
      const quantity = Number(item.quantity ?? item.qty ?? item.qtyToAdd);
      const unitCost = Number(item.unitCost ?? body.unitCost ?? 0);
      if (!productId || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0) throw new Error("INVALID_ITEM");
      return { productId, quantity, unitCost };
    });
    const invoiceNumber = typeof body.invoiceNumber === "string" && body.invoiceNumber.trim()
      ? body.invoiceNumber.trim()
      : `PO-${Date.now()}`;
    const result = await prisma.$transaction(async (tx) => {
      if (body.supplierId) {
        const supplier = await tx.supplier.findUnique({ where: { id: String(body.supplierId) } });
        if (!supplier) throw new Error("SUPPLIER_NOT_FOUND");
      }
      const existing = await tx.purchase.findUnique({ where: { invoiceNumber } });
      if (existing) throw new Error("DUPLICATE_INVOICE");
      const resolvedItems: Array<{ productId: string; quantity: number; unitCost: number }> = [];
      for (const item of items) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (!product || product.isActive === false) throw new Error("PRODUCT_NOT_FOUND");
        const unitCost = item.unitCost > 0 ? item.unitCost : Number(product.buyPrice ?? 0);
        resolvedItems.push({ ...item, unitCost });
      }
      const subtotal = Number(resolvedItems.reduce((sum, item) => sum + item.quantity * item.unitCost, 0).toFixed(2));
      const total = body.total === undefined ? subtotal : Number(body.total);
      if (!Number.isFinite(total) || total < 0) throw new Error("INVALID_TOTAL");
      const purchase = await tx.purchase.create({
        data: {
          id: `PUR-${crypto.randomUUID()}`,
          invoiceNumber,
          supplierId: typeof body.supplierId === "string" && body.supplierId ? body.supplierId : null,
          subtotal,
          total,
          status: "RECEIVED",
        },
      });
      for (const item of resolvedItems) {
        await tx.purchaseItem.create({
          data: {
            id: crypto.randomUUID(),
            purchaseId: purchase.id,
            productId: item.productId,
            quantity: item.quantity,
            unitCost: item.unitCost,
            subtotal: item.quantity * item.unitCost,
          },
        });
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
            ...(item.unitCost > 0 ? { buyPrice: item.unitCost } : {}),
            updatedAt: new Date(),
          },
        });
        await tx.stockMovement.create({
          data: {
            id: crypto.randomUUID(),
            productId: item.productId,
            type: "IN",
            quantity: item.quantity,
            note: `Pembelian ${invoiceNumber}`,
            sourceType: "PURCHASE",
            sourceId: purchase.id,
          },
        });
      }
      await tx.finance.create({
        data: {
          id: `FIN-${crypto.randomUUID()}`,
          date: new Date().toISOString(),
          type: "Keluar",
          category: "Pembelian",
          amount: total,
          description: `Pembelian ${invoiceNumber}`,
          sourceType: "PURCHASE",
          sourceId: purchase.id,
        },
      });
      return tx.purchase.findUnique({
        where: { id: purchase.id },
        include: { supplier: true, items: { include: { product: true } } },
      });
    });
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_ITEM") return NextResponse.json({ success: false, error: "SKU, jumlah, atau harga modal tidak valid." }, { status: 400 });
    if (error instanceof Error && error.message === "DUPLICATE_INVOICE") return NextResponse.json({ success: false, error: "Nomor invoice pembelian sudah digunakan." }, { status: 409 });
    if (error instanceof Error && error.message === "PRODUCT_NOT_FOUND") return NextResponse.json({ success: false, error: "Produk tidak ditemukan atau sudah diarsipkan. Stok tidak berubah." }, { status: 404 });
    if (error instanceof Error && error.message === "SUPPLIER_NOT_FOUND") return NextResponse.json({ success: false, error: "Supplier tidak ditemukan." }, { status: 404 });
    if (error instanceof Error && error.message === "INVALID_TOTAL") return NextResponse.json({ success: false, error: "Total pembelian tidak valid." }, { status: 400 });
    console.error("POST purchases failed", error);
    return NextResponse.json({ success: false, error: "Pembelian gagal. Perubahan stok dan riwayat telah dibatalkan." }, { status: 500 });
  }
}
