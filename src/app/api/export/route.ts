import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

const csv = (value: unknown) => {
  const raw = String(value ?? "");
  const safe = /^[=+@\t\r-]/.test(raw) ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const type = new URL(request.url).searchParams.get("type") || "products";
    const supabase = getSupabaseClient();
    let rows: string[] = [];
    let filename = "export.csv";
    if (type === "products") {
      const data = await fetchAllPages((from, to) => supabase.from("tw_products").select("*").order("name").range(from, to));
      filename = `Data_Barang_${Date.now()}.csv`;
      rows = [["SKU","Nama Barang","Kategori","Harga Beli","Harga Retail","Harga Grosir","Stok","Satuan","Status"].map(csv).join(","), ...(data ?? []).map(p => [p.skuCode,p.name,p.category,p.buyPrice,p.retailPrice,p.wholesalePrice,p.stock,p.unit,p.status].map(csv).join(","))];
    } else if (type === "sales") {
      const data = await fetchAllPages((from, to) => supabase.from("tw_sales_history").select("*").order("created_at", { ascending: false }).range(from, to));
      filename = `Data_Penjualan_${Date.now()}.csv`;
      rows = [["ID","Tanggal","Pelanggan","Metode","Total","Dibayar","Kembalian","Status"].map(csv).join(","), ...(data ?? []).map(s => [s.id,s.date,s.customername,s.paymentmethod,s.total,s.pay,s.change,s.status].map(csv).join(","))];
    } else if (type === "customers") {
      const data = await fetchAllPages((from, to) => supabase.from("tw_customers").select("*").order("created_at", { ascending: false }).range(from, to));
      filename = `Data_Pelanggan_${Date.now()}.csv`;
      rows = [["ID","Nama Pelanggan","No Telepon","Alamat"].map(csv).join(","), ...(data ?? []).map(c => [c.id,c.name,c.phone,c.address].map(csv).join(","))];
    } else if (type === "finances") {
      const data = await fetchAllPages((from, to) => supabase.from("tw_finances").select("*").order("created_at", { ascending: false }).range(from, to));
      filename = `Data_Keuangan_${Date.now()}.csv`;
      rows = [["ID","Tanggal","Jenis","Kategori","Nominal","Keterangan","Sumber Modul","ID Sumber"].map(csv).join(","), ...(data ?? []).map(f => [f.id,f.date,f.type,f.category,f.amount,f.description,f.source_type,f.source_id].map(csv).join(","))];
    } else {
      return NextResponse.json({ success: false, error: "Jenis export tidak didukung." }, { status: 400 });
    }
    return new NextResponse("\\uFEFF" + rows.join("\\r\\n"), { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, private",
    }});
  } catch (error) {
    console.error("GET export failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengekspor data dari database." }, { status: 500 });
  }
}
