import { NextResponse } from "next/server";
import { getStore, StoreError } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const playerId = searchParams.get("playerId");
    if (!playerId) {
      return NextResponse.json(
        { error: "Parameter playerId wajib diisi." },
        { status: 400 }
      );
    }

    const summary = await getStore().getPlayerSummary(playerId);
    return NextResponse.json(summary, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memuat ringkasan peserta." },
      { status: 500 }
    );
  }
}
