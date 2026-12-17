import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "kasirq-access-token";
const REFRESH_COOKIE = "kasirq-refresh-token";

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) {
      return NextResponse.json({ success: false, error: "Permintaan login tidak valid." }, { status: 403 });
    }
    const ownerEmail = process.env.KASIRQ_OWNER_EMAIL?.trim().toLowerCase();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!ownerEmail || !supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json({ success: false, error: "Login belum dikonfigurasi. Pemilik perlu mengatur KASIRQ_OWNER_EMAIL dan koneksi Supabase." }, { status: 503 });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "Email dan password wajib diisi." }, { status: 400 });
    const { email, password } = body as { email?: unknown; password?: unknown };
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return NextResponse.json({ success: false, error: "Email dan password wajib diisi." }, { status: 400 });
    }
    if (email.trim().toLowerCase() !== ownerEmail) {
      return NextResponse.json({ success: false, error: "Akun ini tidak memiliki akses pemilik." }, { status: 403 });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session || !data.user.email || data.user.email.toLowerCase() !== ownerEmail) {
      return NextResponse.json({ success: false, error: "Email atau password tidak valid." }, { status: 401 });
    }

    const response = NextResponse.json({ success: true, user: { email: data.user.email } });
    const secure = request.nextUrl.protocol === "https:";
    response.cookies.set(ACCESS_COOKIE, data.session.access_token, {
      httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: data.session.expires_in,
    });
    response.cookies.set(REFRESH_COOKIE, data.session.refresh_token, {
      httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    console.error("Owner login failed", error);
    return NextResponse.json({ success: false, error: "Login gagal diproses." }, { status: 500 });
  }
}
