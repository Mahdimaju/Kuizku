import { NextResponse } from "next/server";
import { getStore, StoreError } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      playerId?: unknown;
      questionIndex?: unknown;
      choiceIndex?: unknown;
    } | null;

    if (
      !body ||
      typeof body.playerId !== "string" ||
      typeof body.questionIndex !== "number" ||
      typeof body.choiceIndex !== "number"
    ) {
      return NextResponse.json(
        { error: "Data jawaban tidak lengkap." },
        { status: 400 }
      );
    }

    const result = await getStore().submitAnswer(
      body.playerId,
      body.questionIndex,
      body.choiceIndex
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal menyimpan jawaban. Periksa koneksi lalu coba lagi." },
      { status: 500 }
    );
  }
}
