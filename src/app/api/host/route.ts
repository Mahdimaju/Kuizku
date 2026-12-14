import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getStore, StoreError } from "@/lib/store";
import type { HostAction } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_DEV_PIN = "3311";

function isValidHostPin(request: Request): { ok: boolean; pinIsDefault: boolean } {
  const configured = process.env.HOST_PIN;
  const expected = configured && configured.length > 0 ? configured : DEFAULT_DEV_PIN;
  const supplied = request.headers.get("x-host-pin") ?? "";

  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return { ok: false, pinIsDefault: !configured };
  }
  return {
    ok: crypto.timingSafeEqual(a, b),
    pinIsDefault: !configured,
  };
}

function isValidAction(value: unknown): value is HostAction {
  if (!value || typeof value !== "object") return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === "start_question" ||
    type === "next_question" ||
    type === "lock_ppt" ||
    type === "review_question" ||
    type === "toggle_reveal" ||
    type === "show_leaderboard" ||
    type === "reset_session"
  );
}

export async function GET(request: Request) {
  const auth = isValidHostPin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "PIN host salah. Masukkan PIN yang benar untuk membuka kontrol presenter." },
      { status: 401 }
    );
  }

  try {
    const snapshot = await getStore().getHostSnapshot();
    return NextResponse.json(
      { ...snapshot, pinIsDefault: auth.pinIsDefault },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memuat panel host." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = isValidHostPin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "PIN host salah. Aksi ditolak." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as unknown;
    if (!isValidAction(body)) {
      return NextResponse.json({ error: "Aksi host tidak dikenali." }, { status: 400 });
    }

    const store = getStore();
    await store.hostAction(body);
    const snapshot = await store.getHostSnapshot();
    return NextResponse.json({ ...snapshot, pinIsDefault: auth.pinIsDefault });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memperbarui status kuis." },
      { status: 500 }
    );
  }
}
