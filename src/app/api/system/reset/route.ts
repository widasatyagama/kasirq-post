import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerPassword } from "@/lib/owner-auth";

// Credential checks are implemented, but execution remains blocked until
// scoped backup/restore and cross-module reconciliation are fully verified.
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ success: false, error: "Permintaan reset tidak valid." }, { status: 403 });
    const expectedPassword = process.env.KASIRQ_OWNER_PASSWORD;
    if (!expectedPassword) return NextResponse.json({ success: false, error: "Password owner belum dikonfigurasi." }, { status: 503 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "Konfirmasi reset tidak valid." }, { status: 400 });
    const { ownerId, password, scope } = body as { ownerId?: unknown; password?: unknown; scope?: unknown };
    if (ownerId !== "owner") return NextResponse.json({ success: false, error: "Ketik ID owner secara tepat untuk konfirmasi reset." }, { status: 400 });
    if (typeof password !== "string" || !password || !await verifyOwnerPassword(password, expectedPassword)) return NextResponse.json({ success: false, error: "Password owner tidak valid." }, { status: 401 });
    const allowedScopes = ["input", "debts", "sales", "purchases", "finances", "operations"];
    if (typeof scope !== "string" || !allowedScopes.includes(scope)) return NextResponse.json({ success: false, error: "Ruang lingkup reset tidak valid." }, { status: 400 });
    return NextResponse.json({ success: false, error: "Reset belum dijalankan: backup yang dapat dipulihkan dan rekonsiliasi dampak lintas modul belum terverifikasi. Tidak ada data yang dihapus." }, { status: 410 });
  } catch (error) {
    console.error("System reset request failed", error);
    return NextResponse.json({ success: false, error: "Permintaan reset gagal diproses. Tidak ada data yang dihapus." }, { status: 500 });
  }
}
