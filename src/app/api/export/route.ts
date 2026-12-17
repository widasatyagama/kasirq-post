import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const csv = (value: unknown) => {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `\u0027${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(request: Request) {
  try {
    const type = new URL(request.url).searchParams.get("type") || "products";
    let rows: string[] = [];
    let filename = "export.csv";

    if (type === "products") {
      const products = await prisma.product.findMany({ orderBy: { name: "asc" } });
      filename = `Data_Barang_${Date.now()}.csv`;
      rows = [
        ["SKU", "Nama Barang", "Kategori", "Harga Beli", "Harga Retail", "Harga Grosir", "Stok", "Satuan", "Status"].map(csv).join(","),
        ...products.map((p) => [p.id, p.name, p.category, p.buyPrice, p.retailPrice, p.wholesalePrice, p.stock, p.unit, p.status].map(csv).join(",")),
      ];
    } else if (type === "sales") {
      const sales = await prisma.sale.findMany({ orderBy: { createdAt: "desc" } });
      filename = `Data_Penjualan_${Date.now()}.csv`;
      rows = [
        ["ID", "Tanggal", "Pelanggan", "Metode", "Total", "Dibayar", "Kembalian", "Status"].map(csv).join(","),
        ...sales.map((s) => [s.id, s.date, s.customerName, s.paymentMethod, s.total, s.pay, s.change, s.status].map(csv).join(",")),
      ];
    } else if (type === "customers") {
      const customers = await prisma.customer.findMany({ orderBy: { createdAt: "desc" } });
      filename = `Data_Pelanggan_${Date.now()}.csv`;
      rows = [
        ["ID", "Nama Pelanggan", "No Telepon", "Alamat"].map(csv).join(","),
        ...customers.map((c) => [c.id, c.name, c.phone, c.address].map(csv).join(",")),
      ];
    } else if (type === "finances") {
      const finances = await prisma.finance.findMany({ orderBy: { createdAt: "desc" } });
      filename = `Data_Keuangan_${Date.now()}.csv`;
      rows = [
        ["ID", "Tanggal", "Jenis", "Kategori", "Nominal", "Keterangan", "Sumber Modul", "ID Sumber"].map(csv).join(","),
        ...finances.map((f) => [f.id, f.date, f.type, f.category, f.amount, f.description, f.sourceType, f.sourceId].map(csv).join(",")),
      ];
    } else {
      return NextResponse.json({ success: false, error: "Jenis export tidak didukung." }, { status: 400 });
    }

    return new NextResponse("\uFEFF" + rows.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET export failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengekspor data." }, { status: 500 });
  }
}
