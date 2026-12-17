import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Read the legacy tables directly so backup works BEFORE additive migrations.
    const [products, sales, customers, suppliers, debts, finances, available] = await Promise.all([
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_products ORDER BY "skuCode"`,
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_sales_history ORDER BY created_at, id`,
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_customers ORDER BY id`,
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_suppliers ORDER BY id`,
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_debts ORDER BY id`,
      prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_finances ORDER BY created_at, id`,
      prisma.$queryRaw<Array<{ categories: boolean; stockMovements: boolean; purchases: boolean; purchaseItems: boolean }>>`
        SELECT
          to_regclass('public.tw_categories') IS NOT NULL AS categories,
          to_regclass('public.tw_stock_movements') IS NOT NULL AS "stockMovements",
          to_regclass('public.tw_purchases') IS NOT NULL AS purchases,
          to_regclass('public.tw_purchase_items') IS NOT NULL AS "purchaseItems"
      `,
    ]);

    const tables = available[0] ?? { categories: false, stockMovements: false, purchases: false, purchaseItems: false };
    const [categories, stockMovements, purchases, purchaseItems] = await Promise.all([
      tables.categories ? prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_categories ORDER BY id` : Promise.resolve([]),
      tables.stockMovements ? prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_stock_movements ORDER BY created_at, id` : Promise.resolve([]),
      tables.purchases ? prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_purchases ORDER BY created_at, id` : Promise.resolve([]),
      tables.purchaseItems ? prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT * FROM public.tw_purchase_items ORDER BY id` : Promise.resolve([]),
    ]);

    const backup = {
      format: "kasirq-database-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      includes: ["tw_products", "tw_sales_history", "tw_customers", "tw_suppliers", "tw_debts", "tw_finances"],
      optionalTablesIncluded: tables,
      protectedMasterData: ["tw_products (SKU identifiers)", "tw_categories"],
      data: { products, sales, customers, suppliers, debts, finances, categories, stockMovements, purchases, purchaseItems },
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
