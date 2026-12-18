import { NextResponse } from "next/server";

// Reset stays disabled until a recoverable backup, scoped impact preview,
// cross-module reconciliation, and an auditable reset process are verified.
// Owner login is intentionally not a reset prerequisite for this single-owner app.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Reset sementara belum siap: backup terverifikasi dan pemeriksaan dampak lintas modul harus diselesaikan terlebih dahulu. Login pemilik tidak diperlukan.",
    },
    { status: 410 }
  );
}
