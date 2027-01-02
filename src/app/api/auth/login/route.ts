import { NextRequest, NextResponse } from "next/server";
import { createOwnerSession } from "@/lib/owner-auth";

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
    return NextResponse.json({ configured: false, error: "Status akun owner belum dapat diperiksa." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan login tidak valid." }, { status: 403 });
    const sessionSecret = process.env.KASIRQ_SESSION_SECRET;
    if (!sessionSecret) return NextResponse.json({ success: false, error: "Sesi owner belum dikonfigurasi pada Preview." }, { status: 503 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "ID owner dan password wajib diisi." }, { status: 400 });
    const { ownerId, password } = body as { ownerId?: unknown; password?: unknown };
    if (typeof ownerId !== "string" || !/^[A-Za-z0-9_-]{3,32}$/.test(ownerId) || typeof password !== "string" || !password) {
      return NextResponse.json({ success: false, error: "ID owner atau password tidak valid." }, { status: 400 });
    }
    const valid = await ownerRpc("kasirq_verify_owner", { p_owner_id: ownerId, p_password: password });
    if (valid !== true) return NextResponse.json({ success: false, error: "ID owner atau password tidak valid." }, { status: 401 });
    const token = await createOwnerSession(sessionSecret);
    const response = NextResponse.json({ success: true, user: { id: ownerId, role: "owner" } });
    response.cookies.set("kasirq-owner-session", token, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "strict", path: "/", maxAge: 43200 });
    return response;
  } catch (error) {
    console.error("Owner login failed", error);
    return NextResponse.json({ success: false, error: "Login gagal diproses." }, { status: 500 });
  }
}
