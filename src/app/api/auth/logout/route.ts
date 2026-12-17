import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ success: false, error: "Permintaan logout tidak valid." }, { status: 403 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const refreshToken = request.cookies.get("kasirq-refresh-token")?.value;
  if (supabaseUrl && supabaseAnonKey && refreshToken) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    try {
      const { data } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (data.session) await supabase.auth.signOut({ scope: "local" });
    } catch (error) {
      console.warn("Supabase session revocation failed; browser cookies will still be cleared.", error);
    }
  }

  const response = NextResponse.json({ success: true });
  const cookieOptions = { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "strict" as const, path: "/", maxAge: 0 };
  response.cookies.set("kasirq-access-token", "", cookieOptions);
  response.cookies.set("kasirq-refresh-token", "", cookieOptions);
  return response;
}
