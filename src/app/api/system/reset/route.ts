import { NextResponse } from "next/server";

// Destructive reset is intentionally disabled until authenticated owner-only
// authorization, an explicit backup workflow, and an auditable reset process exist.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Reset sistem dinonaktifkan sementara demi keamanan data. Hubungi pemilik sistem.",
    },
    { status: 410 }
  );
}
