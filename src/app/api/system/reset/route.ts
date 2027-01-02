import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BackupProof = { createdAt: unknown; checksum: unknown; proof: unknown };

function verifyBackupProof(value: BackupProof, secret: string): boolean {
  const { createdAt, checksum, proof } = value;
  if (typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt)) ||
      typeof checksum !== "string" || !/^[a-f0-9]{64}$/.test(checksum) ||
      typeof proof !== "string" || !/^[a-f0-9]{64}$/.test(proof)) return false;
  const age = Date.now() - Date.parse(createdAt);
  if (age < -5 * 60 * 1000 || age > 24 * 60 * 60 * 1000) return false;
  const expected = createHmac("sha256", secret).update(`${checksum}:${createdAt}`).digest();
  const supplied = Buffer.from(proof, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin)
      return NextResponse.json({ success: false, error: "Permintaan reset tidak valid." }, { status: 403 });

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json({ success: false, error: "Konfirmasi reset tidak valid." }, { status: 400 });

    const { ownerId, password, scope, databaseBackup, excelBackup } = body as {
      ownerId?: unknown; password?: unknown; scope?: unknown;
      databaseBackup?: BackupProof; excelBackup?: BackupProof;
    };
    if (scope !== "all_database" && scope !== "operational_database")
      return NextResponse.json({ success: false, error: "Kategori reset tidak diizinkan." }, { status: 400 });
    if (typeof ownerId !== "string" || !/^[A-Za-z0-9_-]{3,32}$/.test(ownerId))
      return NextResponse.json({ success: false, error: "ID Owner tidak valid." }, { status: 400 });
    if (typeof password !== "string" || password.length < 1 || password.length > 4)
      return NextResponse.json({ success: false, error: "Password Owner tidak valid." }, { status: 401 });

    const secret = process.env.KASIRQ_SESSION_SECRET;
    if (!secret) return NextResponse.json({ success: false, error: "Validasi backup belum dikonfigurasi di server." }, { status: 503 });
    if (!databaseBackup || !excelBackup || !verifyBackupProof(databaseBackup, secret) || !verifyBackupProof(excelBackup, secret))
      return NextResponse.json({ success: false, error: "Backup Database dan Backup Excel wajib dibuat ulang dan tervalidasi sebelum reset." }, { status: 400 });

    const verifier = getSupabaseClient();
    const { data: valid, error: ownerError } = await verifier.rpc("kasirq_verify_owner", {
      p_owner_id: ownerId, p_password: password,
    });
    if (ownerError) throw ownerError;
    if (valid !== true) return NextResponse.json({ success: false, error: "ID Owner atau password tidak valid." }, { status: 401 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.WIDAWIDU_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    if (!supabaseUrl || !serviceKey)
      return NextResponse.json({ success: false, error: "Kunci akses database server belum dikonfigurasi. Reset tetap terkunci." }, { status: 503 });

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const rpc = scope === "all_database" ? "kasirq_reset_all_database" : "kasirq_reset_operational_database";
    const { data, error } = await admin.rpc(rpc);
    if (error) {
      if (error.message.includes("SKU_COUNT_MISMATCH"))
        return NextResponse.json({ success: false, error: "Jumlah SKU bukan 242. Reset transaksi dibatalkan tanpa menghapus data." }, { status: 409 });
      if (error.message.includes("Could not find the function") || error.code === "PGRST202")
        return NextResponse.json({ success: false, error: "Migrasi reset belum diterapkan. Tidak ada data yang dihapus." }, { status: 503 });
      throw error;
    }
    if (!data || data.success !== true || data.scope !== scope)
      return NextResponse.json({ success: false, error: "Verifikasi hasil reset gagal. Periksa database sebelum tindakan lain." }, { status: 500 });

    return NextResponse.json({ success: true, message: scope === "all_database"
      ? "Reset All Database selesai. Akun Owner, Role ID, identitas autentikasi, dan logika sistem tetap dipertahankan."
      : "Reset Database Transaksi selesai. Seluruh 242 SKU, harga, stok, kategori, akun Owner, Role ID, identitas autentikasi, dan logika sistem tetap dipertahankan.", result: data });
  } catch (error) {
    console.error("KasirQ system reset failed", error);
    return NextResponse.json({ success: false, error: "Reset gagal diproses. Periksa status database; jangan ulangi sebelum verifikasi." }, { status: 500 });
  }
}
