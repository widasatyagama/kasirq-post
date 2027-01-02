import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerSession } from "@/lib/owner-auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicPaths = ["/login", "/setup", "/api/auth/login", "/api/auth/setup", "/api/auth/logout"];
  if (publicPaths.includes(pathname)) return NextResponse.next();

  const readOnly = process.env.VERCEL_ENV === "preview" && process.env.KASIRQ_PREVIEW_READ_ONLY === "true";
  if (readOnly && pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    return NextResponse.json({ success: false, error: "Mode Preview hanya dapat dibaca; perubahan data dinonaktifkan." }, { status: 403 });
  }
  const isApi = pathname.startsWith("/api/");
  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan lintas origin ditolak." }, { status: 403 });
  }

  const secret = process.env.KASIRQ_SESSION_SECRET;
  if (!secret) {
    if (isApi) return NextResponse.json({ success: false, error: "Sesi owner belum dikonfigurasi." }, { status: 503 });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("setup", "required");
    return NextResponse.redirect(url);
  }
  const token = request.cookies.get("kasirq-owner-session")?.value;
  if (!token || !await verifyOwnerSession(token, secret)) {
    if (isApi) return NextResponse.json({ success: false, error: "Sesi owner tidak valid atau telah berakhir." }, { status: 401 });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|icon-192\\.png|icon-512\\.png|manifest.json|manifest.webmanifest|sw.js).*)"] };
