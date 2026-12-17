import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const asNumber = (value: unknown, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
};

export async function GET() {
  try {
    // Initialize Supabase only when the request executes, never during build.
    const supabase = getSupabaseClient();
    const { data: products, error } = await supabase
      .from("tw_products")
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: (products ?? []).map((product) => ({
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
        isActive: product.isActive !== false,
        status: product.status ?? "active",
        updated_at: product.updated_at,
      })),
    });
  } catch (error) {
    console.error("GET /api/products failed", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data produk dari database kasir." },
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
    const sku = typeof body.skuCode === "string" ? body.skuCode.trim() :
      typeof body.sku === "string" ? body.sku.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const buyPrice = asNumber(body.buyPrice ?? body.costPrice);
    const retailPrice = asNumber(body.retailPrice ?? body.price);
    const wholesalePrice = asNumber(body.wholesalePrice);
    const stock = asNumber(body.stock);

    if (!sku || !name) {
      return NextResponse.json({ success: false, error: "SKU dan nama barang wajib diisi." }, { status: 400 });
    }
    if ([buyPrice, retailPrice, wholesalePrice, stock].some((n) => !Number.isFinite(n) || n < 0)) {
      return NextResponse.json({ success: false, error: "Harga dan stok harus berupa angka nol atau lebih." }, { status: 400 });
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          id: sku,
          name,
          category: typeof body.category === "string" && body.category.trim() ? body.category.trim() : "Umum",
          buyPrice,
          retailPrice,
          wholesalePrice,
          stock,
          unit: typeof body.unit === "string" && body.unit.trim() ? body.unit.trim() : "kg",
          isActive: true,
          status: "active",
          updatedAt: new Date(),
        },
      });
      if (stock > 0) {
        await tx.stockMovement.create({
          data: {
            id: crypto.randomUUID(),
            productId: sku,
            type: "IN",
            quantity: stock,
            note: "Stok awal saat produk didaftarkan",
            sourceType: "PRODUCT_INITIAL_STOCK",
            sourceId: sku,
          },
        });
      }
      return created;
    });
    return NextResponse.json({ success: true, data: product }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ success: false, error: "SKU sudah digunakan. SKU lama tidak diubah." }, { status: 409 });
    }
    console.error("POST /api/products failed", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan produk." }, { status: 500 });
  }
}
