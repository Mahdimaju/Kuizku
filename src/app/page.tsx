"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TimelineProgress } from "@/components/TimelineProgress";
import { CHOICE_LABELS, PUBLIC_QUESTIONS } from "@/lib/questions-public";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import type { PlayerSummary, QuizState } from "@/lib/types";

const STORAGE_KEY = "tkti_kel3_player_v1";

interface SavedSession {
  playerId: string;
  sessionId: string;
  name: string;
}

function readSavedSession(): SavedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (parsed.playerId && parsed.sessionId && parsed.name) {
      return parsed as SavedSession;
    }
    return null;
  } catch {
    return null;
  }
}

export default function PlayerPage() {
  const [quizState, setQuizState] = useState<QuizState | null>(null);
  const [savedPlayer, setSavedPlayer] = useState<SavedSession | null>(null);
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [selectedChoiceMap, setSelectedChoiceMap] = useState<Record<number, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchSummary = useCallback(async (playerId: string) => {
    const res = await fetch(`/api/me?playerId=${encodeURIComponent(playerId)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PlayerSummary;
  }, []);

  const syncAll = useCallback(
    async (activePlayer: SavedSession | null) => {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        const payload = (await res.json()) as QuizState & { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || "Server kuis tidak merespons.");
        }
        setQuizState(payload);
        setErrorMsg(null);

        if (activePlayer) {
          if (activePlayer.sessionId !== payload.sessionId) {
            window.localStorage.removeItem(STORAGE_KEY);
            setSavedPlayer(null);
            setSummary(null);
            setSelectedChoiceMap({});
            setSessionNotice(
              "Sesi kuis baru dimulai oleh presenter. Masukkan namamu lagi untuk ikut."
            );
          } else {
            const me = await fetchSummary(activePlayer.playerId);
            if (me && !me.joined) {
              window.localStorage.removeItem(STORAGE_KEY);
              setSavedPlayer(null);
              setSummary(null);
              setSessionNotice(
                "Data sesi sebelumnya tidak ditemukan. Silakan masuk ulang."
              );
            } else if (me) {
              setSummary(me);
            }
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Koneksi ke server kuis terganggu. Periksa jaringan lalu muat ulang."
        );
      } finally {
        setLoading(false);
      }
    },
    [fetchSummary]
  );

  useEffect(() => {
    const restored = readSavedSession();
    if (restored) {
      setSavedPlayer(restored);
    }
    void syncAll(restored);
  }, [syncAll]);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    const channel = sb
      ? sb
          .channel("quiz_state_player")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "quiz_state" },
            () => {
              void syncAll(savedPlayer);
            }
          )
          .subscribe()
      : null;

    // Fallback polling menjaga HP tetap sinkron jika WebSocket terblokir WiFi kampus.
    const intervalMs = quizState?.mode === "supabase" ? 3000 : 2000;
    const timer = window.setInterval(() => {
      void syncAll(savedPlayer);
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
      if (sb && channel) {
        void sb.removeChannel(channel);
      }
    };
  }, [quizState?.mode, savedPlayer, syncAll]);

  useEffect(() => {
    if (quizState?.phase !== "question") return;
    setNowMs(Date.now());
    const tick = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(tick);
  }, [quizState?.phase, quizState?.currentQuestion, quizState?.questionStartedAt]);

  const secondsLeft = useMemo(() => {
    if (!quizState || quizState.phase !== "question" || !quizState.questionStartedAt) {
      return quizState?.durationSec ?? 35;
    }
    const elapsedSec = Math.floor(
      (nowMs - Date.parse(quizState.questionStartedAt)) / 1000
    );
    return Math.max(0, quizState.durationSec - Math.max(0, elapsedSec));
  }, [quizState, nowMs]);

  async function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setErrorMsg("Tulis nama panggilanmu dulu sebelum bergabung.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setSessionNotice(null);

    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json()) as {
        id?: string;
        sessionId?: string;
        name?: string;
        error?: string;
      };
      if (!res.ok || !data.id || !data.sessionId || !data.name) {
        throw new Error(data.error || "Gagal masuk ke sesi kuis.");
      }
      const nextPlayer: SavedSession = {
        playerId: data.id,
        sessionId: data.sessionId,
        name: data.name,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPlayer));
      setSavedPlayer(nextPlayer);
      setNameInput("");
      await syncAll(nextPlayer);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mendaftar. Coba kirim ulang."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAnswer(choiceIndex: number) {
    if (!savedPlayer || !quizState || quizState.phase !== "question") return;
    const qIdx = quizState.currentQuestion;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: savedPlayer.playerId,
          questionIndex: qIdx,
          choiceIndex,
        }),
      });
      const data = (await res.json()) as { saved?: boolean; error?: string; code?: string };
      if (!res.ok) {
        if (data.code === "ALREADY_ANSWERED") {
          await syncAll(savedPlayer);
          return;
        }
        throw new Error(data.error || "Jawaban gagal dikirim.");
      }
      setSelectedChoiceMap((prev) => ({ ...prev, [qIdx]: choiceIndex }));
      await syncAll(savedPlayer);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan jawaban. Coba ketuk ulang."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const currentQuestion = quizState
    ? PUBLIC_QUESTIONS[quizState.currentQuestion] ?? PUBLIC_QUESTIONS[0]
    : null;

  const alreadyAnsweredCurrent =
    quizState && quizState.phase === "question"
      ? (summary?.answeredQuestions.includes(quizState.currentQuestion) ?? false) ||
        selectedChoiceMap[quizState.currentQuestion] !== undefined
      : false;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 py-5 sm:px-6 sm:py-8">
      <header className="mb-6 flex items-baseline justify-between gap-4 border-b border-[#d6d0c4] pb-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#57534e]">
            KELOMPOK 3 · TKTI PERTEMUAN 11
          </p>
          <p className="font-display text-lg font-bold text-[#1c1917]">
            Cek Intuisi Ketahanan TI
          </p>
        </div>
        {savedPlayer && (
          <span className="max-w-[140px] truncate rounded-md border border-[#78716c] bg-white px-2.5 py-1 text-xs font-semibold text-[#1c1917]">
            {savedPlayer.name}
          </span>
        )}
      </header>

      {quizState?.mode === "local-preview" && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-[#78716c] bg-[#f1ede4] px-3.5 py-2 text-xs font-medium text-[#57534e]"
        >
          Mode Pratinjau Lokal (Supabase belum terhubung). Data disimpan sementara di server lokal.
        </div>
      )}

      {sessionNotice && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-[#115e59] bg-[#e6f2f1] px-4 py-3 text-sm font-medium text-[#115e59]"
        >
          {sessionNotice}
        </div>
      )}

      <main className="flex flex-1 flex-col justify-center">
        {loading && !quizState ? (
          <section
            aria-busy="true"
            className="rounded-xl border border-[#d6d0c4] bg-white p-6 text-center"
          >
            <h1 className="font-display text-2xl font-bold text-[#1c1917]">
              Menyambungkan ke sesi kuis
            </h1>
            <p className="mt-2 text-sm text-[#57534e]">
              Menunggu status ruang kelas dari server.
            </p>
          </section>
        ) : errorMsg && !quizState ? (
          <section
            role="alert"
            className="rounded-xl border-2 border-[#9a3412] bg-[#fceee8] p-6"
          >
            <h1 className="font-display text-2xl font-bold text-[#9a3412]">
              Belum bisa terhubung ke kuis
            </h1>
            <p className="mt-2 text-sm text-[#1c1917]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void syncAll(savedPlayer);
              }}
              className="mt-5 min-h-[48px] rounded-lg bg-[#c2410c] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9a3412] active:bg-[#7c2d12]"
            >
              Muat Ulang Koneksi
            </button>
          </section>
        ) : !savedPlayer ? (
          <section className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8">
            <h1 className="font-display text-[clamp(1.65rem,5vw,2.1rem)] font-bold leading-tight text-[#1c1917]">
              Tes instingmu sebelum kita bedah materinya.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#57534e] sm:text-base">
              Ada 5 kasus singkat tentang pemantauan sistem, aturan backup, DRP, RPO,
              dan RTO. Jawaban benar disimpan dulu dan dibahas bersama di slide
              proyektor.
            </p>

            <div className="my-6">
              <TimelineProgress activeIndex={0} emphasis="normal" />
            </div>

            <form onSubmit={handleJoin} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="player-name"
                  className="mb-1.5 block text-sm font-semibold text-[#1c1917]"
                >
                  Nama panggilan atau NIM singkat
                </label>
                <input
                  id="player-name"
                  name="name"
                  type="text"
                  autoComplete="nickname"
                  maxLength={30}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Contoh: Dika atau Rina"
                  aria-describedby={errorMsg ? "join-error" : "join-hint"}
                  className="min-h-[48px] w-full rounded-lg border-2 border-[#78716c] bg-[#faf8f4] px-4 py-3 text-base text-[#1c1917] placeholder:text-[#57534e] focus:border-[#115e59] focus:bg-white"
                />
                <p id="join-hint" className="mt-1.5 text-xs text-[#57534e]">
                  Tanpa akun atau kata sandi. Maksimal 30 karakter.
                </p>
              </div>

              {errorMsg && (
                <p
                  id="join-error"
                  role="alert"
                  className="rounded-lg border border-[#9a3412] bg-[#fceee8] px-3.5 py-2.5 text-sm font-medium text-[#9a3412]"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[52px] w-full rounded-lg bg-[#c2410c] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#9a3412] active:bg-[#7c2d12] disabled:opacity-60"
              >
                {submitting ? "Mendaftarkan nama..." : "Masuk ke Sesi Kuis"}
              </button>
            </form>
          </section>
        ) : quizState?.phase === "lobby" ? (
          <section className="rounded-xl border border-[#d6d0c4] bg-white p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold text-[#1c1917] sm:text-3xl">
              Kamu sudah masuk, {savedPlayer.name}.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#57534e] sm:text-base">
              Tunggu presenter memulai Soal 1 dari layar proyektor. Biarkan halaman ini
              tetap terbuka, layar akan berpindah otomatis begitu kuis dimulai.
            </p>
            <div className="mt-6 rounded-lg bg-[#f1ede4] p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                Urutan 5 kasus yang akan dijawab
              </p>
              <TimelineProgress activeIndex={0} emphasis="normal" />
            </div>
          </section>
        ) : quizState?.phase === "question" && currentQuestion ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#57534e]">
                  Soal {currentQuestion.index + 1} dari {PUBLIC_QUESTIONS.length} ·{" "}
                  {currentQuestion.topic}
                </p>
              </div>
              <div
                aria-live="polite"
                className={`rounded-md border px-3 py-1.5 text-sm font-bold ${
                  secondsLeft <= 10
                    ? "border-[#9a3412] bg-[#fceee8] text-[#9a3412]"
                    : "border-[#115e59] bg-[#e6f2f1] text-[#115e59]"
                }`}
              >
                Waktu tersisa: {secondsLeft} dtk
              </div>
            </div>

            <TimelineProgress
              activeIndex={currentQuestion.index}
              completedThrough={currentQuestion.index - 1}
              emphasis="crisis"
            />

            <article className="rounded-xl border border-[#d6d0c4] bg-white p-5 sm:p-6">
              <h1 className="font-display text-[clamp(1.2rem,4vw,1.5rem)] font-bold leading-snug text-[#1c1917]">
                {currentQuestion.prompt}
              </h1>

              {errorMsg && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-[#9a3412] bg-[#fceee8] px-3.5 py-2.5 text-sm font-medium text-[#9a3412]"
                >
                  {errorMsg}
                </p>
              )}

              {alreadyAnsweredCurrent ? (
                <div
                  role="status"
                  className="mt-6 rounded-xl border-2 border-[#115e59] bg-[#e6f2f1] p-5"
                >
                  <p className="text-base font-bold text-[#115e59]">
                    Jawaban tersimpan
                    {selectedChoiceMap[currentQuestion.index] !== undefined
                      ? ` (Pilihan ${CHOICE_LABELS[selectedChoiceMap[currentQuestion.index]]})`
                      : ""}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#1c1917]">
                    Kunci jawaban masih disembunyikan sampai sesi pembahasan di
                    proyektor. Tunggu presenter membuka soal berikutnya.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-3">
                  {currentQuestion.choices.map((choiceText, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAnswer(idx)}
                      className="flex min-h-[56px] w-full items-start gap-3.5 rounded-xl border-2 border-[#78716c] bg-[#faf8f4] p-3.5 text-left transition-colors hover:border-[#115e59] hover:bg-[#e6f2f1] active:bg-[#d5ebe9] disabled:opacity-60"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1c1917] text-sm font-bold text-[#faf8f4]">
                        {CHOICE_LABELS[idx]}
                      </span>
                      <span className="text-sm font-medium leading-snug text-[#1c1917] sm:text-base">
                        {choiceText}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </article>
          </section>
        ) : quizState?.phase === "ppt_lock" || quizState?.phase === "review" ? (
          <section className="rounded-xl bg-[#1c1917] p-6 text-[#faf8f4] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5eead4]">
              Sesi Pembahasan Materi
            </p>
            <h1 className="font-display mt-2 text-2xl font-bold leading-tight text-[#faf8f4] sm:text-3xl">
              Fokus ke Presentasi di Depan
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#f1ede4] sm:text-base">
              Layar kuis dikunci sementara supaya kita bisa membedah hasil tebakan
              kelas lewat slide proyektor. Jawabanmu untuk{" "}
              {summary?.answeredQuestions.length ?? 0} dari {PUBLIC_QUESTIONS.length}{" "}
              soal sudah aman tercatat.
            </p>
            <div className="mt-6 rounded-lg border border-[#57534e] bg-[#292524] p-4 text-sm text-[#fdba74]">
              Skor akhir dan peringkatmu akan muncul otomatis di halaman ini setelah
              sesi materi selesai.
            </div>
          </section>
        ) : quizState?.phase === "leaderboard" ? (
          <section className="space-y-5">
            <div className="rounded-xl bg-[#1c1917] p-6 text-[#faf8f4]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5eead4]">
                Hasil Akhirmu
              </p>
              <h1 className="font-display mt-1 text-3xl font-bold text-[#faf8f4]">
                {summary?.score ?? 0} poin
              </h1>
              <p className="mt-2 text-sm text-[#f1ede4]">
                {summary?.rank
                  ? `Peringkat #${summary.rank} dari ${summary.totalPlayers} peserta · ${summary.correctCount} dari ${summary.totalQuestions} soal tepat.`
                  : "Skor akhir sudah dibuka di layar proyektor."}
              </p>
            </div>

            {summary?.breakdown && (
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[#1c1917]">
                  Ringkasan 5 Kasus yang Dibahas
                </h2>
                {summary.breakdown.map((item) => (
                  <article
                    key={item.questionIndex}
                    className="rounded-xl border border-[#d6d0c4] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#1c1917]">
                        {item.questionIndex + 1}. {item.topic}
                      </p>
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                          item.isCorrect
                            ? "bg-[#e6f2f1] text-[#115e59]"
                            : "bg-[#fceee8] text-[#9a3412]"
                        }`}
                      >
                        {item.isCorrect
                          ? "Tepat"
                          : item.choiceIndex === null
                          ? "Tidak dijawab"
                          : `Pilihanmu ${CHOICE_LABELS[item.choiceIndex]} · Kunci ${CHOICE_LABELS[item.correctIndex]}`}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#57534e]">
                      {item.shortReason}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </main>

      <footer className="mt-8 border-t border-[#d6d0c4] pt-3 text-center text-xs text-[#57534e]">
        <Link
          href="/host"
          className="inline-flex min-h-[44px] items-center px-2 font-medium underline underline-offset-4 hover:text-[#1c1917]"
        >
          Masuk Panel Presenter (/host)
        </Link>
      </footer>
    </div>
  );
}
