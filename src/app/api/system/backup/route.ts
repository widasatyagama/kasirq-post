import { createHash, createHmac } from "node:crypto";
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
      ["finances", "tw_finances", "created_at"],
      ["categories", "tw_categories", "name"],
      ["stockMovements", "tw_stock_movements", "created_at"],
      ["purchases", "tw_purchases", "created_at"],
      ["purchaseItems", "tw_purchase_items", "id"],
      ["debts", "tw_debts", "created_at"],
      ["supplierProducts", "tw_supplier_products", "created_at"],
    ] as const;
    const pageSize = 1000;
    const entries = await Promise.all(tables.map(async ([key, table, order]) => {
      const allRows: any[] = [];
      for (let offset = 0; ; offset += pageSize) {
        const { data: page, error } = await supabase
          .from(table)
          .select("*")
          .order(order, { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw new Error(`Backup ${table}: ${error.message}`);
        const rows = page ?? [];
        allRows.push(...rows);
        if (rows.length < pageSize) break;
      }
      return [key, allRows] as const;
    }));
    const data = Object.fromEntries(entries);
    if (data.products.length !== 242) {
      throw new Error(`Backup ditolak: ditemukan ${data.products.length} SKU, seharusnya 242. Tidak ada data yang diubah.`);
    }
    const recordCounts = Object.fromEntries(entries.map(([key, rows]) => [key, rows.length]));
    const backup = {
      format: "kasirq-database-backup", version: 3, createdAt: new Date().toISOString(),
      includes: tables.map(([, table]) => table),
      recordCounts,
      protectedMasterData: ["tw_products (SKU, nama, kategori, harga beli, harga retail, harga grosir, stok, unit, status)", "tw_categories"],
      data,
    };
    const payload = JSON.stringify(backup, null, 2);
    const checksum = createHash("sha256").update(payload).digest("hex");
    const sessionSecret = process.env.KASIRQ_SESSION_SECRET;
    const backupProof = sessionSecret ? createHmac("sha256", sessionSecret).update(`${checksum}:${backup.createdAt}`).digest("hex") : "";
    const filename = `kasirq-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    return new NextResponse(payload, { headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, private", "X-Backup-SHA256": checksum,
      "X-Backup-Created-At": backup.createdAt,
      ...(backupProof ? { "X-Backup-Proof": backupProof } : {}),
    }});
  } catch (error) {
    console.error("KasirQ backup failed", error);
    return NextResponse.json({ success: false, error: "Backup gagal dibuat. Tidak ada data yang diubah." }, { status: 500 });
  }
}
