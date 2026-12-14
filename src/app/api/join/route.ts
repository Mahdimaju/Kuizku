import { NextResponse } from "next/server";
import { getStore, StoreError } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
    if (!body || typeof body.name !== "string") {
      return NextResponse.json(
        { error: "Masukkan nama panggilan terlebih dahulu." },
        { status: 400 }
      );
    }

    const player = await getStore().joinPlayer(body.name);
    return NextResponse.json(player, { status: 201 });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal bergabung ke sesi kuis. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
