import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = getSupabaseClient();
    const includeArchived = new URL(request.url).searchParams.get("includeArchived") === "true";
    const data = await fetchAllPages((from, to) => {
      let query = supabase
        .from("tw_products")
        .select("*")
        .order("updated_at", { ascending: false });
      if (!includeArchived) query = query.eq("isactive", true);
      return query.range(from, to);
    });
    const links = await fetchAllPages((from, to) =>
      supabase
        .from("tw_supplier_products")
        .select("product_id,supplier:tw_suppliers(id,name)")
        .range(from, to)
    );

    const supplierMap = new Map<string, Array<{ id: string; name: string }>>();
    for (const link of links) {
      const current = supplierMap.get(link.product_id) || [];
      for (const supplier of link.supplier ?? []) {
        if (supplier?.id && supplier?.name) {
          current.push({ id: String(supplier.id), name: String(supplier.name) });
        }
      }
      supplierMap.set(link.product_id, current);
    }

    return NextResponse.json({
      success: true,
      data: data.map((product) => ({
        id: product.skuCode,
        skuCode: product.skuCode,
        sku: product.skuCode,
        name: product.name,
        category: product.category ?? "Umum",
        buyPrice: Number(product.buyPrice ?? 0),
        costPrice: Number(product.buyPrice ?? 0),
        retailPrice: Number(product.retailPrice ?? 0),
        price: Number(product.retailPrice ?? 0),
        wholesalePrice: Number(product.wholesalePrice ?? 0),
        stock: Number(product.stock ?? 0),
        unit: product.unit ?? "kg",
        isActive: product.isactive !== false,
        status: product.status ?? "active",
        updated_at: product.updated_at,
        suppliers: supplierMap.get(product.skuCode) || [],
      })),
    });
  } catch (error) {
    console.error("GET products failed", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data produk." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") {
    return NextResponse.json(
      { success: false, error: "Preview sedang dalam mode hanya-baca." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const sku = String(body.skuCode ?? body.sku ?? "").trim();
    const name = String(body.name ?? "").trim();
    const numeric = (value: unknown) =>
      value === undefined || value === null || value === "" ? 0 : Number(value);

    const payload = {
      skuCode: sku,
      name,
      category: String(body.category ?? "Umum").trim() || "Umum",
      buyPrice: numeric(body.buyPrice ?? body.costPrice),
      retailPrice: numeric(body.retailPrice ?? body.price),
      wholesalePrice: numeric(body.wholesalePrice),
      stock: numeric(body.stock),
      unit: String(body.unit ?? "kg").trim() || "kg",
    };

    if (!sku || !name) {
      return NextResponse.json(
        { success: false, error: "SKU dan nama barang wajib diisi." },
        { status: 400 }
      );
    }

    if (
      [payload.buyPrice, payload.retailPrice, payload.wholesalePrice, payload.stock].some(
        (value) => !Number.isFinite(value) || value < 0
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Harga dan stok harus berupa angka nol atau lebih." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_create_product", {
      p_payload: payload,
    });

    if (error) {
      if (error.message.includes("duplicate key")) {
        return NextResponse.json(
          { success: false, error: "Barcode/SKU ini sudah terdaftar. Pendaftaran ditolak agar tidak terjadi duplikasi. Gunakan SKU yang sudah ada untuk mencatat Pembelian." },
          { status: 409 }
        );
      }
      if (error.message.includes("INVALID_PRODUCT")) {
        return NextResponse.json(
          { success: false, error: "Data produk tidak valid." },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("POST products failed", error);
    return NextResponse.json(
      { success: false, error: "Gagal menyimpan master SKU." },
      { status: 500 }
    );
  }
}
