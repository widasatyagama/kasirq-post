import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [
      products,
      sales,
      customers,
      suppliers,
      debts,
      finances,
      categories,
      stockMovements,
      purchases,
    ] = await Promise.all([
      prisma.product.findMany({ orderBy: { id: "asc" } }),
      prisma.sale.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.customer.findMany({ orderBy: { id: "asc" } }),
      prisma.supplier.findMany({ orderBy: { id: "asc" } }),
      prisma.debt.findMany({ orderBy: { id: "asc" } }),
      prisma.finance.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.category.findMany({ orderBy: { id: "asc" } }),
      prisma.stockMovement.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.purchase.findMany({
        orderBy: { createdAt: "asc" },
        include: { items: true },
      }),
    ]);

    const backup = {
      format: "kasirq-database-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      protectedMasterData: ["products", "categories", "customers", "suppliers"],
      data: {
        products,
        sales,
        customers,
        suppliers,
        debts,
        finances,
        categories,
        stockMovements,
        purchases,
      },
    };
    const payload = JSON.stringify(backup, null, 2);
    const checksum = createHash("sha256").update(payload).digest("hex");
    const filename = `kasirq-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

    return new NextResponse(payload, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, private",
        "X-Backup-SHA256": checksum,
      },
    });
  } catch (error) {
    console.error("KasirQ backup failed", error);
    return NextResponse.json(
      { success: false, error: "Backup gagal dibuat. Tidak ada data yang diubah." },
      { status: 500 },
    );
  }
}
