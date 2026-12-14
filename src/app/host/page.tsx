"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TimelineProgress } from "@/components/TimelineProgress";
import { CHOICE_LABELS, PUBLIC_QUESTIONS } from "@/lib/questions-public";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import type { HostAction, HostSnapshot } from "@/lib/types";

type HostResponse = HostSnapshot & { pinIsDefault?: boolean };

const HOST_PIN_KEY = "tkti_kel3_host_pin";

export default function HostPage() {
  const [pinInput, setPinInput] = useState("");
  const [activePin, setActivePin] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<HostResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadSnapshot = useCallback(async (pin: string) => {
    const res = await fetch("/api/host", {
      headers: { "x-host-pin": pin },
      cache: "no-store",
    });
    const data = (await res.json()) as HostResponse & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Gagal membuka panel presenter.");
    }
    setSnapshot(data);
    setErrorMsg(null);
    return data;
  }, []);

  useEffect(() => {
    const origin = window.location.origin;
    setJoinUrl(origin);
    void QRCode.toDataURL(origin, {
      width: 280,
      margin: 1,
      color: { dark: "#1C1917", light: "#FFFFFF" },
    }).then(setQrDataUrl);

    const storedPin = window.sessionStorage.getItem(HOST_PIN_KEY);
    if (storedPin) {
      setLoading(true);
      void loadSnapshot(storedPin)
        .then(() => setActivePin(storedPin))
        .catch(() => {
          window.sessionStorage.removeItem(HOST_PIN_KEY);
        })
        .finally(() => setLoading(false));
    }
  }, [loadSnapshot]);

  useEffect(() => {
    if (!activePin) return;
    const sb = getSupabaseBrowserClient();
    const channel = sb
      ? sb
          .channel("quiz_state_host")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "quiz_state" },
            () => {
              void loadSnapshot(activePin);
            }
          )
          .subscribe()
      : null;

    // Polling ringan menyegarkan daftar peserta masuk dan jumlah jawaban live.
    const timer = window.setInterval(() => {
      void loadSnapshot(activePin).catch(() => {});
    }, 2000);

    return () => {
      window.clearInterval(timer);
      if (sb && channel) {
        void sb.removeChannel(channel);
      }
    };
  }, [activePin, loadSnapshot]);

  useEffect(() => {
    if (snapshot?.state.phase !== "question") return;
    setNowMs(Date.now());
    const tick = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(tick);
  }, [
    snapshot?.state.phase,
    snapshot?.state.currentQuestion,
    snapshot?.state.questionStartedAt,
  ]);

  useEffect(() => {
    if (!confirmResetOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setConfirmResetOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmResetOpen]);

  const secondsLeft = useMemo(() => {
    const st = snapshot?.state;
    if (!st || st.phase !== "question" || !st.questionStartedAt) {
      return st?.durationSec ?? 35;
    }
    const elapsedSec = Math.floor((nowMs - Date.parse(st.questionStartedAt)) / 1000);
    return Math.max(0, st.durationSec - Math.max(0, elapsedSec));
  }, [snapshot, nowMs]);

  async function handlePinSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = pinInput.trim();
    if (!clean) {
      setErrorMsg("Masukkan PIN presenter terlebih dahulu.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await loadSnapshot(clean);
      window.sessionStorage.setItem(HOST_PIN_KEY, clean);
      setActivePin(clean);
      setPinInput("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "PIN host tidak valid.");
    } finally {
      setLoading(false);
    }
  }

  async function runAction(action: HostAction) {
    if (!activePin) return;
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/host", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-host-pin": activePin,
        },
        body: JSON.stringify(action),
      });
      const data = (await res.json()) as HostResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menjalankan aksi host.");
      }
      setSnapshot(data);
      if (action.type === "reset_session") {
        setConfirmResetOpen(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengubah fase."
      );
    } finally {
      setBusyAction(false);
    }
  }

  if (!activePin || !snapshot) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
        <main className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
            Kelompok 3 · TKTI Pertemuan 11
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#1c1917]">
            Panel Presenter Proyektor
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534e]">
            Halaman ini khusus dibuka di laptop presenter untuk menampilkan QR Code,
            memindah soal, mengunci HP peserta saat PPT berjalan, dan membuka grafik
            jawaban kelas.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="host-pin"
                className="mb-1.5 block text-sm font-semibold text-[#1c1917]"
              >
                PIN Presenter
              </label>
              <input
                id="host-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Masukkan PIN (default lokal: 3311)"
                aria-describedby={errorMsg ? "pin-error" : undefined}
                className="min-h-[48px] w-full rounded-lg border-2 border-[#78716c] bg-[#faf8f4] px-4 py-3 text-base text-[#1c1917] placeholder:text-[#57534e] focus:border-[#115e59] focus:bg-white"
              />
            </div>

            {errorMsg && (
              <p
                id="pin-error"
                role="alert"
                className="rounded-lg border border-[#9a3412] bg-[#fceee8] px-3.5 py-2.5 text-sm font-medium text-[#9a3412]"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] w-full rounded-lg bg-[#115e59] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#0d4a46] disabled:opacity-60"
            >
              {loading ? "Memverifikasi PIN..." : "Buka Panel Presenter"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#d6d0c4] pt-4 text-center">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#57534e] underline underline-offset-4 hover:text-[#1c1917]"
            >
              Kembali ke Halaman Peserta (/)
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { state, players, currentAnsweredCount, distributions, leaderboard, hardestQuestion } =
    snapshot;
  const activeQuestion = PUBLIC_QUESTIONS[state.currentQuestion] ?? PUBLIC_QUESTIONS[0];
  const reviewQuestion = PUBLIC_QUESTIONS[state.reviewQuestion] ?? PUBLIC_QUESTIONS[0];
  const reviewDist = distributions[reviewQuestion.index] ?? [0, 0, 0, 0];
  const reviewTotal = reviewDist.reduce((sum, n) => sum + n, 0);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#d6d0c4] pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
            Panel Presenter · Kelompok 3 TKTI
          </p>
          <p className="font-display text-xl font-bold text-[#1c1917]">
            Monitoring, Backup, dan Pemulihan Bencana
          </p>
        </div>

        <nav aria-label="Kontrol fase presentasi" className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction({ type: "start_question", questionIndex: 0 })}
            className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
              state.phase === "question"
                ? "border-[#c2410c] bg-[#c2410c] text-white"
                : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
            }`}
          >
            Kuis (5 Soal)
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction({ type: "lock_ppt" })}
            className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
              state.phase === "ppt_lock"
                ? "border-[#1c1917] bg-[#1c1917] text-[#faf8f4]"
                : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
            }`}
          >
            Kunci HP (PPT)
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() =>
              void runAction({
                type: "review_question",
                questionIndex: state.reviewQuestion,
              })
            }
            className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
              state.phase === "review"
                ? "border-[#115e59] bg-[#115e59] text-white"
                : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
            }`}
          >
            Bedah Grafik
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction({ type: "show_leaderboard" })}
            className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
              state.phase === "leaderboard"
                ? "border-[#115e59] bg-[#115e59] text-white"
                : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
            }`}
          >
            Leaderboard
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => setConfirmResetOpen(true)}
            className="min-h-[44px] rounded-lg border border-[#9a3412] bg-white px-3.5 py-2 text-sm font-semibold text-[#9a3412] transition-colors hover:bg-[#fceee8]"
          >
            Reset Sesi
          </button>
        </nav>
      </header>

      {(state.mode === "local-preview" || snapshot.pinIsDefault) && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#78716c] bg-[#f1ede4] px-4 py-2.5 text-xs font-medium text-[#57534e]"
        >
          <span>
            {state.mode === "local-preview"
              ? "Mode Pratinjau Lokal (Supabase belum dihubungkan). Cocok untuk latihan lokal."
              : "Terhubung ke Supabase Realtime."}
          </span>
          {snapshot.pinIsDefault && (
            <span>PIN host masih default (3311). Ubah lewat HOST_PIN sebelum kelas.</span>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-lg border-2 border-[#9a3412] bg-[#fceee8] px-4 py-3 text-sm font-medium text-[#9a3412]"
        >
          {errorMsg}
        </div>
      )}

      <main className="flex-1">
        {state.phase === "lobby" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col items-center rounded-xl border border-[#d6d0c4] bg-white p-6 text-center lg:col-span-5">
              <h1 className="font-display text-2xl font-bold text-[#1c1917] sm:text-3xl">
                Scan untuk Ikut Kuis
              </h1>
              <p className="mt-2 text-sm text-[#57534e]">
                5 soal kasus cepat, cukup ketik nama panggilan tanpa login.
              </p>

              <div className="my-5 flex h-[276px] w-[276px] items-center justify-center rounded-xl border-2 border-[#1c1917] bg-white p-2">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code untuk membuka kuis di ${joinUrl}`}
                    width={260}
                    height={260}
                    fetchPriority="high"
                  />
                ) : (
                  <p className="text-sm text-[#57534e]">Menyiapkan QR Code...</p>
                )}
              </div>

              <p className="break-all rounded-md bg-[#f1ede4] px-3 py-1.5 text-sm font-semibold text-[#1c1917]">
                {joinUrl || "Memuat tautan..."}
              </p>

              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  void runAction({ type: "start_question", questionIndex: 0 })
                }
                className="mt-6 min-h-[52px] w-full rounded-lg bg-[#c2410c] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#9a3412] disabled:opacity-60"
              >
                Mulai Soal 1 Sekarang
              </button>
            </div>

            <div className="rounded-xl border border-[#d6d0c4] bg-white p-6 lg:col-span-7">
              <div className="flex items-baseline justify-between gap-4 border-b border-[#d6d0c4] pb-3">
                <h2 className="font-display text-xl font-bold text-[#1c1917]">
                  Peserta di Ruang Tunggu
                </h2>
                <span className="font-display text-2xl font-bold text-[#115e59]">
                  {players.length} orang
                </span>
              </div>

              {players.length === 0 ? (
                <div className="mt-8 rounded-xl border border-dashed border-[#78716c] bg-[#faf8f4] p-6 text-center">
                  <p className="text-base font-semibold text-[#1c1917]">
                    Belum ada mahasiswa yang masuk
                  </p>
                  <p className="mt-1.5 text-sm text-[#57534e]">
                    Arahkan kelas memindai QR Code di kiri atau membuka tautan di HP
                    masing-masing. Daftar nama akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                <ul className="mt-5 flex flex-wrap gap-2.5">
                  {players.map((p) => (
                    <li
                      key={p.id}
                      className="rounded-lg border border-[#d6d0c4] bg-[#f1ede4] px-3.5 py-2 text-sm font-semibold text-[#1c1917]"
                    >
                      {p.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {state.phase === "question" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-[#57534e]">
                  Soal {activeQuestion.index + 1} dari {PUBLIC_QUESTIONS.length} ·{" "}
                  {activeQuestion.topic} ({activeQuestion.presenterLabel})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-[#78716c] bg-white px-4 py-2 text-sm font-bold text-[#1c1917]">
                  Sudah menjawab: {currentAnsweredCount} / {players.length}
                </div>
                <div
                  aria-live="polite"
                  className={`rounded-lg border-2 px-4 py-2 font-display text-lg font-bold ${
                    secondsLeft <= 10
                      ? "border-[#9a3412] bg-[#fceee8] text-[#9a3412]"
                      : "border-[#115e59] bg-[#e6f2f1] text-[#115e59]"
                  }`}
                >
                  {secondsLeft} dtk
                </div>
              </div>
            </div>

            <TimelineProgress
              activeIndex={activeQuestion.index}
              completedThrough={activeQuestion.index - 1}
              emphasis="crisis"
            />

            <article className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8">
              <h1 className="font-display text-[clamp(1.5rem,3vw,2.15rem)] font-bold leading-snug text-[#1c1917]">
                {activeQuestion.prompt}
              </h1>

              <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {activeQuestion.choices.map((text, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3.5 rounded-xl border border-[#78716c] bg-[#faf8f4] p-4"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#1c1917] text-base font-bold text-[#faf8f4]">
                      {CHOICE_LABELS[idx]}
                    </span>
                    <p className="text-base font-medium leading-snug text-[#1c1917]">
                      {text}
                    </p>
                  </div>
                ))}
              </div>
            </article>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {PUBLIC_QUESTIONS.map((q) => (
                  <button
                    key={q.index}
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void runAction({ type: "start_question", questionIndex: q.index })
                    }
                    className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                      q.index === activeQuestion.index
                        ? "border-[#1c1917] bg-[#1c1917] text-[#faf8f4]"
                        : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
                    }`}
                  >
                    Soal {q.index + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runAction({ type: "next_question" })}
                className="min-h-[52px] rounded-lg bg-[#c2410c] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#9a3412] disabled:opacity-60"
              >
                {activeQuestion.index < PUBLIC_QUESTIONS.length - 1
                  ? `Lanjut ke Soal ${activeQuestion.index + 2}`
                  : "Kunci Layar HP & Masuk Sesi PPT"}
              </button>
            </div>
          </section>
        )}

        {state.phase === "ppt_lock" && (
          <section className="rounded-xl bg-[#1c1917] p-8 text-[#faf8f4]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5eead4]">
              Mode Presentasi Aktif
            </p>
            <h1 className="font-display mt-2 text-3xl font-bold text-[#faf8f4]">
              Semua HP peserta sedang terkunci pada layar Fokus ke Presentasi
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#f1ede4]">
              Pindah ke jendela PowerPoint sekarang untuk membedah materi berdua secara
              50:50. Kapan pun kamu ingin menunjukkan persentase jawaban kelas atau
              membuka kunci tiap soal, pilih tombol soal di bawah.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {PUBLIC_QUESTIONS.map((q) => (
                <button
                  key={q.index}
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runAction({ type: "review_question", questionIndex: q.index })
                  }
                  className="focus-on-dark min-h-[48px] rounded-lg border border-[#5eead4] bg-[#292524] px-4 py-2.5 text-sm font-semibold text-[#faf8f4] transition-colors hover:bg-[#115e59]"
                >
                  Grafik Soal {q.index + 1}: {q.topic}
                </button>
              ))}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runAction({ type: "show_leaderboard" })}
                className="focus-on-dark min-h-[48px] rounded-lg bg-[#c2410c] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9a3412]"
              >
                Buka Leaderboard Akhir
              </button>
            </div>
          </section>
        )}

        {state.phase === "review" && (
          <section className="space-y-6">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih soal untuk dibedah">
              {PUBLIC_QUESTIONS.map((q) => (
                <button
                  key={q.index}
                  type="button"
                  aria-pressed={q.index === reviewQuestion.index}
                  disabled={busyAction}
                  onClick={() =>
                    void runAction({ type: "review_question", questionIndex: q.index })
                  }
                  className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                    q.index === reviewQuestion.index
                      ? "border-[#115e59] bg-[#115e59] text-white"
                      : "border-[#78716c] bg-white text-[#1c1917] hover:bg-[#f1ede4]"
                  }`}
                >
                  {q.index + 1}. {q.topic}
                </button>
              ))}
            </div>

            <article className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                    Sebaran pilihan kelas pada Soal {reviewQuestion.index + 1} (
                    {reviewTotal} jawaban masuk)
                  </p>
                  <h1 className="font-display mt-1 text-xl font-bold leading-snug text-[#1c1917] sm:text-2xl">
                    {reviewQuestion.prompt}
                  </h1>
                </div>

                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void runAction({ type: "toggle_reveal" })}
                  className="min-h-[48px] shrink-0 rounded-lg bg-[#c2410c] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9a3412] disabled:opacity-60"
                >
                  {state.revealAnswer
                    ? "Sembunyikan Kunci Jawaban"
                    : "Tampilkan Jawaban Benar"}
                </button>
              </div>

              <div className="mt-6 space-y-4">
                {reviewQuestion.choices.map((choiceText, idx) => {
                  const count = reviewDist[idx] ?? 0;
                  const pct =
                    reviewTotal > 0 ? Math.round((count / reviewTotal) * 100) : 0;
                  const isCorrect =
                    snapshot.revealedKey?.questionIndex === reviewQuestion.index &&
                    snapshot.revealedKey?.correctIndex === idx;

                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border-2 p-4 ${
                        isCorrect
                          ? "border-[#115e59] bg-[#e6f2f1]"
                          : "border-[#d6d0c4] bg-[#faf8f4]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm font-bold ${
                              isCorrect
                                ? "bg-[#115e59] text-white"
                                : "bg-[#1c1917] text-[#faf8f4]"
                            }`}
                          >
                            {CHOICE_LABELS[idx]}
                          </span>
                          <span className="text-sm font-semibold text-[#1c1917] sm:text-base">
                            {choiceText}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm font-bold text-[#1c1917]">
                          {isCorrect && (
                            <span className="rounded bg-[#115e59] px-2 py-0.5 text-xs font-bold text-white">
                              Jawaban Tepat
                            </span>
                          )}
                          <span>
                            {pct}% ({count})
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#d6d0c4]">
                        <div
                          className={`animate-bar h-full rounded-full ${
                            isCorrect ? "bg-[#115e59]" : "bg-[#78716c]"
                          }`}
                          style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {snapshot.revealedKey && (
                <div className="mt-6 rounded-xl border border-[#115e59] bg-[#e6f2f1] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#115e59]">
                    Inti Pembahasan
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-[#1c1917]">
                    {snapshot.revealedKey.shortReason}
                  </p>
                </div>
              )}
            </article>
          </section>
        )}

        {state.phase === "leaderboard" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8 lg:col-span-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#115e59]">
                Klasemen Akhir Kuis Pembuka
              </p>
              <h1 className="font-display mt-1 text-3xl font-bold text-[#1c1917]">
                Peringkat Teratas Kelas
              </h1>

              {leaderboard.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#78716c] bg-[#faf8f4] p-6">
                  <p className="text-base font-semibold text-[#1c1917]">
                    Belum ada peserta yang tercatat pada sesi ini.
                  </p>
                  <p className="mt-1 text-sm text-[#57534e]">
                    Kembali ke Lobby atau Reset Sesi untuk memulai kuis bersama kelas.
                  </p>
                </div>
              ) : (
                <ol className="mt-6 space-y-3">
                  {leaderboard.slice(0, 8).map((entry) => (
                    <li
                      key={entry.playerId}
                      className={`flex items-center justify-between gap-4 rounded-xl border-2 px-5 py-3.5 ${
                        entry.rank === 1
                          ? "border-[#c2410c] bg-[#fceee8]"
                          : "border-[#d6d0c4] bg-[#faf8f4]"
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md font-display text-lg font-bold ${
                            entry.rank === 1
                              ? "bg-[#c2410c] text-white"
                              : "bg-[#1c1917] text-[#faf8f4]"
                          }`}
                        >
                          {entry.rank}
                        </span>
                        <div>
                          <p className="text-base font-bold text-[#1c1917]">
                            {entry.name}
                          </p>
                          <p className="text-xs font-medium text-[#57534e]">
                            {entry.correctCount} dari {PUBLIC_QUESTIONS.length} soal tepat
                          </p>
                        </div>
                      </div>
                      <p className="font-display text-xl font-bold text-[#1c1917]">
                        {entry.totalPoints} poin
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <aside className="space-y-4 lg:col-span-4">
              {hardestQuestion ? (
                <div className="rounded-xl bg-[#1c1917] p-6 text-[#faf8f4]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#fdba74]">
                    Kasus Paling Menjebak
                  </p>
                  <p className="font-display mt-2 text-2xl font-bold text-[#faf8f4]">
                    Soal {hardestQuestion.questionIndex + 1}: {hardestQuestion.topic}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#f1ede4]">
                    Akurasi awal kelas: {hardestQuestion.accuracyPercent}% (
                    {hardestQuestion.correctAnswers} dari {hardestQuestion.totalAnswers}{" "}
                    jawaban tepat).
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#d6d0c4] bg-[#f1ede4] p-6">
                  <p className="text-sm font-semibold text-[#1c1917]">
                    Statistik soal belum tersedia
                  </p>
                  <p className="mt-1 text-sm text-[#57534e]">
                    Akan tampil otomatis begitu minimal ada satu jawaban masuk.
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-[#d6d0c4] bg-white p-5">
                <p className="text-sm font-bold text-[#1c1917]">
                  Total Peserta Sesi Ini
                </p>
                <p className="font-display mt-1 text-3xl font-bold text-[#115e59]">
                  {players.length} orang
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#57534e]">
                  Setiap HP peserta sekarang otomatis menampilkan skor pribadi dan
                  ringkasan 5 topik yang dibahas.
                </p>
              </div>
            </aside>
          </section>
        )}
      </main>

      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/60 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#d6d0c4] bg-white p-6">
            <h2
              id="reset-dialog-title"
              className="font-display text-xl font-bold text-[#1c1917]"
            >
              Mulai sesi baru dari awal?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#57534e]">
              Reset akan mengosongkan ruang tunggu, membuat ID sesi baru, dan
              mengembalikan layar ke QR Code Lobby.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[44px] rounded-lg border border-[#78716c] bg-white px-4 py-2 text-sm font-semibold text-[#1c1917] hover:bg-[#f1ede4]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runAction({ type: "reset_session" })}
                className="min-h-[44px] rounded-lg bg-[#c2410c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9a3412] disabled:opacity-60"
              >
                Ya, Reset Sesi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
