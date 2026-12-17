import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "kasirq-access-token";
const REFRESH_COOKIE = "kasirq-refresh-token";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === "/login";
  const isAuthApi = pathname === "/api/auth/login" || pathname === "/api/auth/logout";
  if (isLogin || isAuthApi) return NextResponse.next();

  const ownerEmail = process.env.KASIRQ_OWNER_EMAIL?.trim().toLowerCase();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const isApi = pathname.startsWith("/api/");

  if (!ownerEmail || !supabaseUrl || !supabaseAnonKey) {
    if (isApi) return NextResponse.json({ success: false, error: "Akses aplikasi belum dikonfigurasi oleh pemilik." }, { status: 503 });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("setup", "required");
    return NextResponse.redirect(url);
  }

  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== request.nextUrl.origin) {
      return NextResponse.json({ success: false, error: "Permintaan lintas origin ditolak." }, { status: 403 });
    }
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!accessToken && !refreshToken) return reject(request, isApi);

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let sessionResponse: NextResponse | null = null;
  let user = accessToken ? (await supabase.auth.getUser(accessToken)).data.user : null;

  if (!user && refreshToken) {
    const refreshed = await supabase.auth.setSession({
      access_token: accessToken ?? "",
      refresh_token: refreshToken,
    });
    if (refreshed.data.session) {
      user = refreshed.data.user;
      sessionResponse = NextResponse.next();
      const secure = request.nextUrl.protocol === "https:";
      sessionResponse.cookies.set(ACCESS_COOKIE, refreshed.data.session.access_token, {
        httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: refreshed.data.session.expires_in,
      });
      sessionResponse.cookies.set(REFRESH_COOKIE, refreshed.data.session.refresh_token, {
        httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30,
      });
    }
  }

  if (!user?.email || user.email.toLowerCase() !== ownerEmail) {
    return reject(request, isApi);
  }

  return sessionResponse ?? NextResponse.next();
}

function reject(request: NextRequest, isApi: boolean) {
  if (isApi) return NextResponse.json({ success: false, error: "Sesi pemilik tidak valid atau telah berakhir." }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js).*)"],
};
