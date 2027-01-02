import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) {
      return NextResponse.json({ success: false, error: "Permintaan reset tidak valid." }, { status: 403 });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Konfirmasi reset tidak valid." }, { status: 400 });
    }

    const { ownerId, password, scope, backupCreatedAt, backupChecksum, backupProof } = body as {
      ownerId?: unknown; password?: unknown; scope?: unknown;
      backupCreatedAt?: unknown; backupChecksum?: unknown; backupProof?: unknown;
    };

    if (scope !== "sales_customers_suppliers") {
      return NextResponse.json({ success: false, error: "Ruang lingkup reset tidak diizinkan." }, { status: 400 });
    }
    if (typeof ownerId !== "string" || !/^[A-Za-z0-9_-]{3,32}$/.test(ownerId)) {
      return NextResponse.json({ success: false, error: "Ketik ID owner yang terdaftar secara tepat untuk konfirmasi reset." }, { status: 400 });
    }
    if (typeof password !== "string" || password.length < 1 || password.length > 4) {
      return NextResponse.json({ success: false, error: "Password owner tidak valid." }, { status: 401 });
    }

    const secret = process.env.KASIRQ_SESSION_SECRET;
    if (!secret) return NextResponse.json({ success: false, error: "Validasi backup belum dikonfigurasi." }, { status: 503 });
    if (typeof backupCreatedAt !== "string" || !Number.isFinite(Date.parse(backupCreatedAt)) ||
        typeof backupChecksum !== "string" || !/^[a-f0-9]{64}$/.test(backupChecksum) ||
        typeof backupProof !== "string" || !/^[a-f0-9]{64}$/.test(backupProof)) {
      return NextResponse.json({ success: false, error: "Backup wajib dibuat ulang sebelum reset." }, { status: 400 });
    }

    const backupAgeMs = Date.now() - Date.parse(backupCreatedAt);
    if (backupAgeMs < -5 * 60 * 1000 || backupAgeMs > 24 * 60 * 60 * 1000) {
      return NextResponse.json({ success: false, error: "Backup sudah kedaluwarsa. Buat backup baru sebelum reset." }, { status: 400 });
    }
    const expectedProof = createHmac("sha256", secret).update(`${backupChecksum}:${backupCreatedAt}`).digest();
    const suppliedProof = Buffer.from(backupProof, "hex");
    if (suppliedProof.length !== expectedProof.length || !timingSafeEqual(suppliedProof, expectedProof)) {
      return NextResponse.json({ success: false, error: "Bukti backup tidak valid. Reset dibatalkan." }, { status: 403 });
    }

    const supabase = getSupabaseClient();
    const { data: valid, error: ownerError } = await supabase.rpc("kasirq_verify_owner", {
      p_owner_id: ownerId, p_password: password,
    });
    if (ownerError) throw ownerError;
    if (valid !== true) return NextResponse.json({ success: false, error: "ID owner atau password tidak valid." }, { status: 401 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.WIDAWIDU_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ success: false, error: "Kunci akses database server belum dikonfigurasi. Reset tetap terkunci." }, { status: 503 });
    }
    const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await adminClient.rpc("kasirq_reset_sales_customers_suppliers");
    if (error) {
      if (error.message.includes("SUPPLIER_PURCHASE_DEPENDENCY")) {
        return NextResponse.json({ success: false, error: "Reset supplier dibatalkan karena masih terhubung ke riwayat pembelian. Tidak ada data yang dihapus." }, { status: 409 });
      }
      if (error.message.includes("SKU_COUNT_MISMATCH")) {
        return NextResponse.json({ success: false, error: "Jumlah SKU bukan 242. Reset dibatalkan tanpa menghapus data." }, { status: 409 });
      }
      if (error.message.includes("Could not find the function") || error.code === "PGRST202") {
        return NextResponse.json({ success: false, error: "Migrasi reset belum diterapkan. Tidak ada data yang dihapus." }, { status: 503 });
      }
      throw error;
    }
    if (!data || data.success !== true || Number(data?.preserved?.products) !== 242) {
      return NextResponse.json({ success: false, error: "Verifikasi perlindungan SKU gagal. Periksa database sebelum tindakan lain." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: "Reset penjualan, pelanggan, dan supplier selesai. Seluruh 242 SKU dan harga tetap dipertahankan.",
      result: data,
    });
  } catch (error) {
    console.error("Scoped system reset failed", error);
    return NextResponse.json({ success: false, error: "Reset gagal diproses. Periksa status database; jangan ulangi sebelum verifikasi." }, { status: 500 });
  }
}
