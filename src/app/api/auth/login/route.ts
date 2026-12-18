import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "kasirq-access-token";
const REFRESH_COOKIE = "kasirq-refresh-token";

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan login tidak valid." }, { status: 403 });
    const ownerEmail = process.env.KASIRQ_OWNER_EMAIL?.trim().toLowerCase();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!ownerEmail || !supabaseUrl || !supabaseAnonKey) return NextResponse.json({ success: false, error: "Autentikasi owner belum dikonfigurasi pada server." }, { status: 503 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "ID owner dan password wajib diisi." }, { status: 400 });
    const { ownerId, password } = body as { ownerId?: unknown; password?: unknown };
    if (ownerId !== "owner") return NextResponse.json({ success: false, error: "ID pemilik tidak valid." }, { status: 403 });
    if (typeof password !== "string" || !password) return NextResponse.json({ success: false, error: "Password wajib diisi." }, { status: 400 });
    const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await supabase.auth.signInWithPassword({ email: ownerEmail, password });
    if (error || !data.session || data.user.email?.toLowerCase() !== ownerEmail) return NextResponse.json({ success: false, error: "ID owner atau password tidak valid." }, { status: 401 });
    const response = NextResponse.json({ success: true, user: { id: "owner", role: "owner" } });
    const secure = request.nextUrl.protocol === "https:";
    response.cookies.set(ACCESS_COOKIE, data.session.access_token, { httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: data.session.expires_in });
    response.cookies.set(REFRESH_COOKIE, data.session.refresh_token, { httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return response;
  } catch (error) {
    console.error("Owner login failed", error);
    return NextResponse.json({ success: false, error: "Login gagal diproses." }, { status: 500 });
  }
}
