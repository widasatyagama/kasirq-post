import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const tables = [
      ["products", "tw_products", "skuCode"],
      ["sales", "tw_sales_history", "created_at"],
      ["customers", "tw_customers", "id"],
      ["suppliers", "tw_suppliers", "id"],
      ["debts", "tw_debts", "id"],
      ["finances", "tw_finances", "created_at"],
      ["categories", "tw_categories", "name"],
      ["stockMovements", "tw_stock_movements", "created_at"],
      ["purchases", "tw_purchases", "created_at"],
      ["purchaseItems", "tw_purchase_items", "id"],
    ] as const;
    const entries = await Promise.all(tables.map(async ([key, table, order]) => {
      const { data, error } = await supabase.from(table).select("*").order(order, { ascending: true });
      if (error) throw new Error(`Backup ${table}: ${error.message}`);
      return [key, data ?? []] as const;
    }));
    const data = Object.fromEntries(entries);
    const backup = {
      format: "kasirq-database-backup", version: 2, createdAt: new Date().toISOString(),
      includes: tables.map(([, table]) => table),
      protectedMasterData: ["tw_products (SKU identifiers)", "tw_categories"],
      data,
    };
    const payload = JSON.stringify(backup, null, 2);
    const checksum = createHash("sha256").update(payload).digest("hex");
    const filename = `kasirq-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    return new NextResponse(payload, { headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, private", "X-Backup-SHA256": checksum,
    }});
  } catch (error) {
    console.error("KasirQ backup failed", error);
    return NextResponse.json({ success: false, error: "Backup gagal dibuat. Tidak ada data yang diubah." }, { status: 500 });
  }
}
