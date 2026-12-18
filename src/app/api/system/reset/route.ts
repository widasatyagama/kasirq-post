import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

// Reset execution remains blocked until scoped restore and reconciliation are verified.
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan reset tidak valid." }, { status: 403 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ success: false, error: "Konfirmasi reset tidak valid." }, { status: 400 });
    const { ownerId, password, scope } = body as { ownerId?: unknown; password?: unknown; scope?: unknown };
    if (typeof ownerId !== "string" || !/^[A-Za-z0-9_-]{3,32}$/.test(ownerId)) return NextResponse.json({ success: false, error: "Ketik ID owner yang terdaftar secara tepat untuk konfirmasi reset." }, { status: 400 });
    if (typeof password !== "string" || password.length < 1 || password.length > 4) return NextResponse.json({ success: false, error: "Password owner tidak valid." }, { status: 401 });
    const allowedScopes = ["input", "debts", "sales", "purchases", "finances", "operations"];
    if (typeof scope !== "string" || !allowedScopes.includes(scope)) return NextResponse.json({ success: false, error: "Ruang lingkup reset tidak valid." }, { status: 400 });
    const supabase = getSupabaseClient();
    const { data: valid, error } = await supabase.rpc("kasirq_verify_owner", { p_owner_id: ownerId, p_password: password });
    if (error) throw error;
    if (valid !== true) return NextResponse.json({ success: false, error: "ID owner atau password tidak valid." }, { status: 401 });
    return NextResponse.json({ success: false, error: "Reset belum dijalankan: pemulihan cadangan dan rekonsiliasi dampak lintas modul belum terverifikasi. Tidak ada data yang dihapus." }, { status: 410 });
  } catch (error) {
    console.error("System reset request failed", error);
    return NextResponse.json({ success: false, error: "Permintaan reset gagal diproses. Tidak ada data yang dihapus." }, { status: 500 });
  }
}
