import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type CartItem = {
  skuCode?: string;
  productId?: string;
  id?: string;
  qty?: number;
  quantity?: number;
  priceMode?: "retail" | "wholesale";
  name?: string;
};

const num = (value: unknown) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : NaN;
};

export async function GET() {
  try {
    const rows = await prisma.sale.findMany({ orderBy: { createdAt: "desc" } });
    const data = rows.map((sale) => ({
      id: sale.id,
      invoiceNo: sale.id,
      date: sale.date,
      createdAt: sale.createdAt,
      totalAmount: Number(sale.total ?? 0),
      total: Number(sale.total ?? 0),
      payAmount: Number(sale.pay ?? 0),
      pay: Number(sale.pay ?? 0),
      changeAmount: Number(sale.change ?? 0),
      change: Number(sale.change ?? 0),
      customerName: sale.customerName ?? "Umum",
      paymentMethod: sale.paymentMethod ?? "Tunai",
      status: sale.status ?? "COMPLETED",
      items: Array.isArray(sale.items) ? sale.items : [],
    }));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET /api/sales failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil riwayat penjualan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") {
    return NextResponse.json(
      { success: false, error: "Preview sedang dalam mode hanya-baca. Transaksi tidak disimpan." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const items = body.items as CartItem[];
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, error: "Item transaksi tidak boleh kosong." }, { status: 400 });
    }

    const paymentRaw = String(body.paymentMethod ?? body.status ?? "Tunai").toLowerCase();
    const isDebt = paymentRaw === "piutang" || paymentRaw === "bon";
    const paymentMethod = isDebt ? "Piutang" : paymentRaw === "transfer" ? "Transfer" : "Tunai";
    const invoiceNo = typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : typeof body.invoiceNo === "string" && body.invoiceNo.trim()
        ? body.invoiceNo.trim()
        : `TRX-${Date.now()}`;
    const customerName = typeof body.customerName === "string" && body.customerName.trim()
      ? body.customerName.trim()
      : isDebt ? "Pelanggan Bon" : "Umum / Tunai";

    const normalized = items.map((item) => {
      const skuCode = String(item.skuCode ?? item.productId ?? item.id ?? "").trim();
      const quantity = num(item.qty ?? item.quantity);
      const priceMode = item.priceMode === "wholesale" ? "wholesale" : "retail";
      if (!skuCode || !Number.isFinite(quantity) || quantity <= 0) throw new Error("INVALID_ITEM");
      return { skuCode, quantity, priceMode };
    });

    const skuCodes = [...new Set(normalized.map((item) => item.skuCode))];
    const products = await prisma.product.findMany({ where: { id: { in: skuCodes }, isActive: { not: false } } });
    const productBySku = new Map(products.map((product) => [product.id, product]));
    if (products.length !== skuCodes.length) {
      return NextResponse.json({ success: false, error: "Satu atau lebih SKU tidak ditemukan atau sudah nonaktif." }, { status: 409 });
    }

    const computedItems = normalized.map((item) => {
      const product = productBySku.get(item.skuCode)!;
      const unitPrice = Number(item.priceMode === "wholesale"
        ? product.wholesalePrice || product.retailPrice || 0
        : product.retailPrice ?? 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error("INVALID_PRICE");
      return {
        skuCode: item.skuCode,
        productId: item.skuCode,
        name: product.name,
        qty: item.quantity,
        quantity: item.quantity,
        unit: product.unit ?? "kg",
        priceMode: item.priceMode,
        sellPrice: unitPrice,
        price: unitPrice,
        buyPrice: Number(product.buyPrice ?? 0),
        subtotal: Number((unitPrice * item.quantity).toFixed(2)),
      };
    });
    const total = Number(computedItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
    const expectedTotal = body.total === undefined ? null : num(body.total);
    if (expectedTotal !== null && (!Number.isFinite(expectedTotal) || Math.abs(expectedTotal - total) > 0.01)) {
      return NextResponse.json({ success: false, error: "Harga atau total keranjang berubah. Muat ulang produk dan periksa transaksi sebelum membayar." }, { status: 409 });
    }
    const paid = isDebt ? Math.max(0, num(body.pay ?? body.payAmount ?? 0)) :
      paymentMethod === "Transfer" ? total : num(body.pay ?? body.payAmount);
    if (!Number.isFinite(paid) || paid < 0 || paid > total && isDebt || !isDebt && paid < total) {
      return NextResponse.json({ success: false, error: isDebt ? "Nominal pembayaran awal tidak valid." : "Pembayaran belum mencukupi total transaksi." }, { status: 400 });
    }
    const change = paymentMethod === "Tunai" ? Number((paid - total).toFixed(2)) : 0;
    const date = new Date().toISOString();

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.sale.findUnique({ where: { id: invoiceNo } });
      if (existing) throw new Error("DUPLICATE_INVOICE");

      // Conditional decrement prevents negative stock and handles concurrent checkouts.
      for (const item of computedItems) {
        const update = await tx.product.updateMany({
          where: { id: item.skuCode, stock: { gte: item.qty }, isActive: { not: false } },
          data: { stock: { decrement: item.qty }, updatedAt: new Date() },
        });
        if (update.count !== 1) throw new Error("INSUFFICIENT_STOCK");
        await tx.stockMovement.create({
          data: {
            id: crypto.randomUUID(),
            productId: item.skuCode,
            type: "OUT",
            quantity: -item.qty,
            note: `Penjualan ${invoiceNo}`,
            sourceType: "SALE",
            sourceId: invoiceNo,
          },
        });
      }

      await tx.sale.create({
        data: {
          id: invoiceNo,
          date,
          items: computedItems,
          total,
          paymentMethod,
          customerName,
          pay: paid,
          change,
          status: isDebt ? "Bon" : paymentMethod,
        },
      });

      const customer = await tx.customer.findFirst({
        where: { name: { equals: customerName, mode: "insensitive" } },
      });
      if (!customer && customerName !== "Umum / Tunai") {
        await tx.customer.create({
          data: { id: `CUST-${crypto.randomUUID()}`, name: customerName },
        });
      }

      if (isDebt) {
        const remaining = Number((total - paid).toFixed(2));
        await tx.debt.create({
          data: {
            id: `PIU-${crypto.randomUUID()}`,
            trxId: invoiceNo,
            customerName,
            amount: total,
            paidAmount: paid,
            remainingAmount: remaining,
            date,
            status: remaining <= 0 ? "Lunas" : "Belum Lunas",
          },
        });
      }

      if (paid > 0) {
        await tx.finance.create({
          data: {
            id: `FIN-${crypto.randomUUID()}`,
            date,
            type: "Masuk",
            category: "Penjualan",
            amount: isDebt ? paid : total,
            description: `Pembayaran ${invoiceNo} - ${customerName}`,
            sourceType: "SALE",
            sourceId: invoiceNo,
          },
        });
      }
      return { invoiceNo, total, paid, change, remainingDebt: Number((total - paid).toFixed(2)) };
    });

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_ITEM") return NextResponse.json({ success: false, error: "SKU dan jumlah item harus valid." }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_PRICE") return NextResponse.json({ success: false, error: "Harga produk tidak valid." }, { status: 400 });
    if (error instanceof Error && error.message === "DUPLICATE_INVOICE") return NextResponse.json({ success: false, error: "Nomor transaksi sudah digunakan." }, { status: 409 });
    if (error instanceof Error && error.message === "INSUFFICIENT_STOCK") return NextResponse.json({ success: false, error: "Stok tidak mencukupi. Periksa kembali stok produk." }, { status: 409 });
    console.error("POST /api/sales failed", error);
    return NextResponse.json({ success: false, error: "Transaksi gagal. Tidak ada perubahan stok atau catatan transaksi yang disimpan." }, { status: 500 });
  }
}
