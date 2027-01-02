import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("tw_close_books")
      .select("*")
      .order("closed_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (error) {
    console.error("GET close books failed", error);
    return NextResponse.json({ success: false, error: "Riwayat tutup buku belum tersedia. Pastikan migrasi database sudah diterapkan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (process.env.KASIRQ_PREVIEW_READ_ONLY === "true") {
    return NextResponse.json({ success: false, error: "Preview sedang dalam mode hanya-baca." }, { status: 403 });
  }
  try {
    const body = await request.json();
    const physicalCash = Number(body.physicalCash);
    if (!Number.isFinite(physicalCash) || physicalCash < 0) {
      return NextResponse.json({ success: false, error: "Nominal kas fisik harus berupa angka nol atau lebih." }, { status: 400 });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("kasirq_close_book", {
      p_physical_cash: physicalCash,
      p_closed_by: typeof body.closedBy === "string" ? body.closedBy : "Pemilik",
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("INVALID_PHYSICAL_CASH")) {
        return NextResponse.json({ success: false, error: "Nominal kas fisik tidak valid." }, { status: 400 });
      }
      if (message.includes("EMPTY_PERIOD")) {
        return NextResponse.json({ success: false, error: "Belum ada periode transaksi baru yang dapat ditutup." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("POST close book failed", error);
    return NextResponse.json({ success: false, error: "Tutup buku gagal disimpan. Periode aktif tidak berubah." }, { status: 500 });
  }
}
