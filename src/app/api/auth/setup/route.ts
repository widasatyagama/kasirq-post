import { NextRequest, NextResponse } from "next/server";

async function ownerRpc(name: string, args: Record<string, unknown> = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Konfigurasi penyimpanan akun belum tersedia.");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Penyimpanan akun tidak dapat diakses.");
  return response.json();
}

export async function GET() {
  try {
    const configured = await ownerRpc("kasirq_owner_status");
    return NextResponse.json({ configured: configured === true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ configured: false, error: "Status pendaftaran tidak dapat diperiksa." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan pendaftaran tidak valid." }, { status: 403 });
    const setupToken = process.env.KASIRQ_OWNER_SETUP_TOKEN;
    if (!setupToken) return NextResponse.json({ success: false, error: "Token pendaftaran Preview belum tersedia. Hubungi pengelola deployment." }, { status: 503 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "Data akun tidak valid." }, { status: 400 });
    const { ownerId, password, confirmPassword } = body as { ownerId?: unknown; password?: unknown; confirmPassword?: unknown };
    if (typeof ownerId !== "string" || !/^[A-Za-z0-9_-]{3,32}$/.test(ownerId)) return NextResponse.json({ success: false, error: "ID harus 3–32 karakter: huruf, angka, garis bawah, atau tanda hubung." }, { status: 400 });
    if (typeof password !== "string" || password.length < 1 || password.length > 4) return NextResponse.json({ success: false, error: "Password wajib diisi dan maksimal 4 karakter." }, { status: 400 });
    if (password !== confirmPassword) return NextResponse.json({ success: false, error: "Konfirmasi password tidak sama." }, { status: 400 });
    const created = await ownerRpc("kasirq_create_owner", { p_owner_id: ownerId, p_password: password, p_setup_token: setupToken });
    if (created !== true) return NextResponse.json({ success: false, error: "Akun owner sudah dibuat atau pendaftaran tidak dapat diproses." }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Owner setup failed", error);
    return NextResponse.json({ success: false, error: "Pembuatan akun gagal diproses." }, { status: 500 });
  }
}
