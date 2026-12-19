import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/supabase-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseClient();
    const rows = await fetchAllPages((from, to) => supabase.from("tw_debts").select("*").order("created_at", { ascending: false }).range(from, to));
    const data = (rows ?? []).map((debt: any) => {
      const amount = Number(debt.amount ?? 0);
      const paidamount = Number(debt.paidamount ?? 0);
      const remainingamount = debt.remainingamount == null ? Math.max(0, amount - paidamount) : Math.max(0, Number(debt.remainingamount));
      return { ...debt, amount, paidamount, remainingamount, remainingAmount: remainingamount, trxId: debt.trxid, customerName: debt.customername, paidAmount: paidamount, status: debt.status ?? (remainingamount <= 0 ? "Lunas" : "Belum Lunas") };
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET debts failed", error);
    return NextResponse.json({ success: false, error: "Gagal mengambil data piutang dari database KasirQ." }, { status: 500 });
  }
}
