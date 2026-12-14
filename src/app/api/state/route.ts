import { NextResponse } from "next/server";
import { getStore, StoreError } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getStore().getState();
    return NextResponse.json(state, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memuat status kuis dari server." },
      { status: 500 }
    );
  }
}
