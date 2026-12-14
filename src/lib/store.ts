import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_QUESTIONS, QUESTION_DURATION_SEC } from "./questions-public";
import { SERVER_ANSWERS } from "./questions-server";
import {
  buildDistribution,
  buildLeaderboard,
  calculatePoints,
  findHardestQuestion,
} from "./scoring";
import type {
  AnswerRecord,
  HostAction,
  HostSnapshot,
  PlayerRecord,
  PlayerSummary,
  QuizPhase,
  QuizState,
} from "./types";

export class StoreError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "StoreError";
    this.status = status;
    this.code = code;
  }
}

export interface QuizStore {
  getState(): Promise<QuizState>;
  joinPlayer(rawName: string): Promise<PlayerRecord>;
  submitAnswer(
    playerId: string,
    questionIndex: number,
    choiceIndex: number
  ): Promise<{ saved: true }>;
  getPlayerSummary(playerId: string): Promise<PlayerSummary>;
  getHostSnapshot(): Promise<HostSnapshot>;
  hostAction(action: HostAction): Promise<QuizState>;
}

function validatePlayerName(rawName: string): string {
  const clean = rawName.trim().replace(/\s+/g, " ");
  if (clean.length < 1 || clean.length > 30) {
    throw new StoreError(
      "Nama panggilan harus antara 1 sampai 30 karakter.",
      400,
      "INVALID_NAME"
    );
  }
  return clean;
}

function validateChoice(questionIndex: number, choiceIndex: number): void {
  if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex > 4) {
    throw new StoreError("Nomor soal tidak valid.", 400, "INVALID_QUESTION");
  }
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) {
    throw new StoreError("Pilihan jawaban tidak valid.", 400, "INVALID_CHOICE");
  }
}

function computeNextState(current: QuizState, action: HostAction): QuizState {
  const nowIso = new Date().toISOString();
  switch (action.type) {
    case "start_question": {
      const idx = Math.min(Math.max(action.questionIndex, 0), 4);
      return {
        ...current,
        phase: "question",
        currentQuestion: idx,
        questionStartedAt: nowIso,
        revealAnswer: false,
      };
    }
    case "next_question": {
      if (current.phase !== "question") {
        return {
          ...current,
          phase: "question",
          currentQuestion: 0,
          questionStartedAt: nowIso,
          revealAnswer: false,
        };
      }
      if (current.currentQuestion < PUBLIC_QUESTIONS.length - 1) {
        return {
          ...current,
          phase: "question",
          currentQuestion: current.currentQuestion + 1,
          questionStartedAt: nowIso,
          revealAnswer: false,
        };
      }
      return {
        ...current,
        phase: "ppt_lock",
        revealAnswer: false,
      };
    }
    case "lock_ppt":
      return {
        ...current,
        phase: "ppt_lock",
        revealAnswer: false,
      };
    case "review_question": {
      const idx = Math.min(Math.max(action.questionIndex, 0), 4);
      return {
        ...current,
        phase: "review",
        reviewQuestion: idx,
        revealAnswer: false,
      };
    }
    case "toggle_reveal":
      return {
        ...current,
        revealAnswer:
          typeof action.reveal === "boolean" ? action.reveal : !current.revealAnswer,
      };
    case "show_leaderboard":
      return {
        ...current,
        phase: "leaderboard",
        revealAnswer: true,
      };
    case "reset_session":
      return {
        ...current,
        sessionId: crypto.randomUUID(),
        phase: "lobby",
        currentQuestion: 0,
        questionStartedAt: null,
        reviewQuestion: 0,
        revealAnswer: false,
      };
  }
}

function assemblePlayerSummary(
  state: QuizState,
  player: PlayerRecord | null,
  players: PlayerRecord[],
  answers: AnswerRecord[]
): PlayerSummary {
  if (!player) {
    return {
      joined: false,
      playerName: null,
      answeredQuestions: [],
      leaderboardReady: false,
      score: null,
      correctCount: null,
      totalQuestions: PUBLIC_QUESTIONS.length,
      rank: null,
      totalPlayers: null,
      breakdown: null,
    };
  }

  const myAnswers = answers.filter((a) => a.playerId === player.id);
  const answeredQuestions = myAnswers
    .map((a) => a.questionIndex)
    .sort((a, b) => a - b);

  if (state.phase !== "leaderboard") {
    return {
      joined: true,
      playerName: player.name,
      answeredQuestions,
      leaderboardReady: false,
      score: null,
      correctCount: null,
      totalQuestions: PUBLIC_QUESTIONS.length,
      rank: null,
      totalPlayers: null,
      breakdown: null,
    };
  }

  const board = buildLeaderboard(players, answers);
  const myRankEntry = board.find((b) => b.playerId === player.id);

  const breakdown = PUBLIC_QUESTIONS.map((q) => {
    const ans = myAnswers.find((a) => a.questionIndex === q.index);
    const key = SERVER_ANSWERS[q.index];
    return {
      questionIndex: q.index,
      topic: q.topic,
      choiceIndex: ans ? ans.choiceIndex : null,
      correctIndex: key.correctIndex,
      isCorrect: ans ? ans.isCorrect : false,
      shortReason: key.shortReason,
    };
  });

  return {
    joined: true,
    playerName: player.name,
    answeredQuestions,
    leaderboardReady: true,
    score: myRankEntry?.totalPoints ?? 0,
    correctCount: myRankEntry?.correctCount ?? 0,
    totalQuestions: PUBLIC_QUESTIONS.length,
    rank: myRankEntry?.rank ?? null,
    totalPlayers: board.length,
    breakdown,
  };
}

function assembleHostSnapshot(
  state: QuizState,
  players: PlayerRecord[],
  answers: AnswerRecord[]
): HostSnapshot {
  const distributions = PUBLIC_QUESTIONS.map((q) =>
    buildDistribution(answers, q.index)
  );
  const answerCountsByQuestion = distributions.map((dist) =>
    dist.reduce((acc, n) => acc + n, 0)
  );
  const currentAnsweredCount =
    answerCountsByQuestion[state.currentQuestion] ?? 0;
  const leaderboard = buildLeaderboard(players, answers);
  const hardestQuestion = findHardestQuestion(answers);

  let revealedKey: HostSnapshot["revealedKey"] = null;
  if (state.phase === "review" && state.revealAnswer) {
    const key = SERVER_ANSWERS[state.reviewQuestion];
    revealedKey = {
      questionIndex: key.index,
      correctIndex: key.correctIndex,
      shortReason: key.shortReason,
    };
  }

  return {
    state,
    players,
    currentAnsweredCount,
    distributions,
    answerCountsByQuestion,
    leaderboard,
    hardestQuestion,
    revealedKey,
  };
}

// shortcut: fallback memori hanya untuk pengembangan lokal single-process saat env Supabase kosong; di production Vercel wajib isi env Supabase.
export function createMemoryStore(): QuizStore {
  let state: QuizState = {
    sessionId: crypto.randomUUID(),
    phase: "lobby",
    currentQuestion: 0,
    questionStartedAt: null,
    reviewQuestion: 0,
    revealAnswer: false,
    durationSec: QUESTION_DURATION_SEC,
    mode: "local-preview",
  };
  let players: PlayerRecord[] = [];
  let answers: AnswerRecord[] = [];

  return {
    async getState() {
      return { ...state };
    },
    async joinPlayer(rawName: string) {
      const name = validatePlayerName(rawName);
      const record: PlayerRecord = {
        id: crypto.randomUUID(),
        sessionId: state.sessionId,
        name,
        createdAt: new Date().toISOString(),
      };
      players.push(record);
      return record;
    },
    async submitAnswer(playerId, questionIndex, choiceIndex) {
      validateChoice(questionIndex, choiceIndex);
      if (state.phase !== "question") {
        throw new StoreError(
          "Pertanyaan belum dibuka atau sudah ditutup.",
          409,
          "PHASE_CLOSED"
        );
      }
      if (questionIndex !== state.currentQuestion) {
        throw new StoreError(
          "Nomor soal tidak sesuai dengan soal yang sedang berjalan.",
          409,
          "WRONG_QUESTION"
        );
      }
      const player = players.find(
        (p) => p.id === playerId && p.sessionId === state.sessionId
      );
      if (!player) {
        throw new StoreError(
          "Sesi peserta tidak ditemukan. Silakan masuk ulang dengan nama panggilan.",
          404,
          "PLAYER_NOT_FOUND"
        );
      }
      const dup = answers.find(
        (a) =>
          a.sessionId === state.sessionId &&
          a.playerId === playerId &&
          a.questionIndex === questionIndex
      );
      if (dup) {
        throw new StoreError(
          "Jawaban untuk soal ini sudah dikirim.",
          409,
          "ALREADY_ANSWERED"
        );
      }

      const key = SERVER_ANSWERS[questionIndex];
      const isCorrect = choiceIndex === key.correctIndex;
      const startedMs = state.questionStartedAt
        ? Date.parse(state.questionStartedAt)
        : Date.now();
      const points = calculatePoints(
        isCorrect,
        Date.now() - startedMs,
        state.durationSec
      );

      answers.push({
        id: crypto.randomUUID(),
        sessionId: state.sessionId,
        playerId,
        questionIndex,
        choiceIndex,
        isCorrect,
        points,
        createdAt: new Date().toISOString(),
      });
      return { saved: true };
    },
    async getPlayerSummary(playerId) {
      const activePlayers = players.filter((p) => p.sessionId === state.sessionId);
      const activeAnswers = answers.filter((a) => a.sessionId === state.sessionId);
      const player = activePlayers.find((p) => p.id === playerId) ?? null;
      return assemblePlayerSummary(state, player, activePlayers, activeAnswers);
    },
    async getHostSnapshot() {
      const activePlayers = players.filter((p) => p.sessionId === state.sessionId);
      const activeAnswers = answers.filter((a) => a.sessionId === state.sessionId);
      return assembleHostSnapshot(state, activePlayers, activeAnswers);
    },
    async hostAction(action) {
      state = computeNextState(state, action);
      if (action.type === "reset_session") {
        players = [];
        answers = [];
      }
      return { ...state };
    },
  };
}

interface QuizStateRow {
  id: number;
  session_id: string;
  phase: QuizPhase;
  current_question: number;
  question_started_at: string | null;
  review_question: number;
  reveal_answer: boolean;
}

function mapStateRow(row: QuizStateRow): QuizState {
  return {
    sessionId: row.session_id,
    phase: row.phase,
    currentQuestion: row.current_question,
    questionStartedAt: row.question_started_at,
    reviewQuestion: row.review_question,
    revealAnswer: row.reveal_answer,
    durationSec: QUESTION_DURATION_SEC,
    mode: "supabase",
  };
}

function createSupabaseStore(client: SupabaseClient): QuizStore {
  async function loadState(): Promise<QuizState> {
    const { data, error } = await client
      .from("quiz_state")
      .select(
        "id, session_id, phase, current_question, question_started_at, review_question, reveal_answer"
      )
      .eq("id", 1)
      .single();

    if (error || !data) {
      throw new StoreError(
        "Gagal membaca tabel quiz_state di Supabase. Pastikan supabase/schema.sql sudah dijalankan.",
        500,
        "DB_STATE_ERROR"
      );
    }
    return mapStateRow(data as QuizStateRow);
  }

  async function loadSessionData(sessionId: string) {
    const [playersRes, answersRes] = await Promise.all([
      client
        .from("players")
        .select("id, session_id, name, created_at")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true }),
      client
        .from("answers")
        .select(
          "id, session_id, player_id, question_index, choice_index, is_correct, points, created_at"
        )
        .eq("session_id", sessionId),
    ]);

    if (playersRes.error || answersRes.error) {
      throw new StoreError(
        "Gagal memuat data peserta atau jawaban dari Supabase.",
        500,
        "DB_READ_ERROR"
      );
    }

    const players: PlayerRecord[] = (playersRes.data ?? []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      name: r.name,
      createdAt: r.created_at,
    }));

    const answers: AnswerRecord[] = (answersRes.data ?? []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      playerId: r.player_id,
      questionIndex: r.question_index,
      choiceIndex: r.choice_index,
      isCorrect: r.is_correct,
      points: r.points,
      createdAt: r.created_at,
    }));

    return { players, answers };
  }

  return {
    async getState() {
      return loadState();
    },
    async joinPlayer(rawName: string) {
      const name = validatePlayerName(rawName);
      const state = await loadState();
      const { data, error } = await client
        .from("players")
        .insert({ session_id: state.sessionId, name })
        .select("id, session_id, name, created_at")
        .single();

      if (error || !data) {
        throw new StoreError(
          "Gagal mendaftarkan nama peserta ke Supabase.",
          500,
          "DB_JOIN_ERROR"
        );
      }

      return {
        id: data.id,
        sessionId: data.session_id,
        name: data.name,
        createdAt: data.created_at,
      };
    },
    async submitAnswer(playerId, questionIndex, choiceIndex) {
      validateChoice(questionIndex, choiceIndex);
      const state = await loadState();

      if (state.phase !== "question") {
        throw new StoreError(
          "Pertanyaan belum dibuka atau sudah ditutup.",
          409,
          "PHASE_CLOSED"
        );
      }
      if (questionIndex !== state.currentQuestion) {
        throw new StoreError(
          "Nomor soal tidak sesuai dengan soal yang sedang berjalan.",
          409,
          "WRONG_QUESTION"
        );
      }

      const { data: playerRow } = await client
        .from("players")
        .select("id")
        .eq("id", playerId)
        .eq("session_id", state.sessionId)
        .maybeSingle();

      if (!playerRow) {
        throw new StoreError(
          "Sesi peserta tidak ditemukan. Silakan masuk ulang dengan nama panggilan.",
          404,
          "PLAYER_NOT_FOUND"
        );
      }

      const key = SERVER_ANSWERS[questionIndex];
      const isCorrect = choiceIndex === key.correctIndex;
      const startedMs = state.questionStartedAt
        ? Date.parse(state.questionStartedAt)
        : Date.now();
      const points = calculatePoints(
        isCorrect,
        Date.now() - startedMs,
        state.durationSec
      );

      const { error } = await client.from("answers").insert({
        session_id: state.sessionId,
        player_id: playerId,
        question_index: questionIndex,
        choice_index: choiceIndex,
        is_correct: isCorrect,
        points,
      });

      if (error) {
        if (error.code === "23505") {
          throw new StoreError(
            "Jawaban untuk soal ini sudah dikirim.",
            409,
            "ALREADY_ANSWERED"
          );
        }
        throw new StoreError(
          "Gagal menyimpan jawaban ke Supabase.",
          500,
          "DB_ANSWER_ERROR"
        );
      }

      return { saved: true };
    },
    async getPlayerSummary(playerId) {
      const state = await loadState();
      const { players, answers } = await loadSessionData(state.sessionId);
      const player = players.find((p) => p.id === playerId) ?? null;
      return assemblePlayerSummary(state, player, players, answers);
    },
    async getHostSnapshot() {
      const state = await loadState();
      const { players, answers } = await loadSessionData(state.sessionId);
      return assembleHostSnapshot(state, players, answers);
    },
    async hostAction(action) {
      const current = await loadState();
      const next = computeNextState(current, action);
      const { data, error } = await client
        .from("quiz_state")
        .update({
          session_id: next.sessionId,
          phase: next.phase,
          current_question: next.currentQuestion,
          question_started_at: next.questionStartedAt,
          review_question: next.reviewQuestion,
          reveal_answer: next.revealAnswer,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select(
          "id, session_id, phase, current_question, question_started_at, review_question, reveal_answer"
        )
        .single();

      if (error || !data) {
        throw new StoreError(
          "Gagal memperbarui status kuis di Supabase.",
          500,
          "DB_UPDATE_ERROR"
        );
      }
      return mapStateRow(data as QuizStateRow);
    },
  };
}

declare global {
  var __tktiMemoryStore: QuizStore | undefined;
}

export function getStore(): QuizStore {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (url && serviceKey) {
    const client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return createSupabaseStore(client);
  }

  if (process.env.VERCEL === "1") {
    throw new StoreError(
      "Environment variable Supabase belum diisi di Vercel (NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY).",
      503,
      "MISSING_SUPABASE_ENV"
    );
  }

  if (!globalThis.__tktiMemoryStore) {
    globalThis.__tktiMemoryStore = createMemoryStore();
  }
  return globalThis.__tktiMemoryStore;
}
