export type QuizPhase =
  | "lobby"
  | "question"
  | "ppt_lock"
  | "review"
  | "leaderboard";

export interface PublicQuestion {
  index: number;
  topic: string;
  presenterLabel: "Presenter 1" | "Presenter 2";
  prompt: string;
  choices: [string, string, string, string];
}

export interface ServerAnswerKey {
  index: number;
  correctIndex: number;
  shortReason: string;
}

export interface QuizState {
  sessionId: string;
  phase: QuizPhase;
  currentQuestion: number;
  questionStartedAt: string | null;
  reviewQuestion: number;
  revealAnswer: boolean;
  durationSec: number;
  mode: "supabase" | "local-preview";
}

export interface PlayerRecord {
  id: string;
  sessionId: string;
  name: string;
  createdAt: string;
}

export interface AnswerRecord {
  id: string;
  sessionId: string;
  playerId: string;
  questionIndex: number;
  choiceIndex: number;
  isCorrect: boolean;
  points: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  totalPoints: number;
  correctCount: number;
  answeredCount: number;
  rank: number;
}

export interface HardestQuestionSummary {
  questionIndex: number;
  topic: string;
  totalAnswers: number;
  correctAnswers: number;
  accuracyPercent: number;
}

export interface PlayerQuestionBreakdown {
  questionIndex: number;
  topic: string;
  choiceIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  shortReason: string;
}

export interface PlayerSummary {
  joined: boolean;
  playerName: string | null;
  answeredQuestions: number[];
  leaderboardReady: boolean;
  score: number | null;
  correctCount: number | null;
  totalQuestions: number;
  rank: number | null;
  totalPlayers: number | null;
  breakdown: PlayerQuestionBreakdown[] | null;
}

export interface HostSnapshot {
  state: QuizState;
  players: PlayerRecord[];
  currentAnsweredCount: number;
  distributions: number[][];
  answerCountsByQuestion: number[];
  leaderboard: LeaderboardEntry[];
  hardestQuestion: HardestQuestionSummary | null;
  revealedKey: {
    questionIndex: number;
    correctIndex: number;
    shortReason: string;
  } | null;
}

export type HostAction =
  | { type: "start_question"; questionIndex: number }
  | { type: "next_question" }
  | { type: "lock_ppt" }
  | { type: "review_question"; questionIndex: number }
  | { type: "toggle_reveal"; reveal?: boolean }
  | { type: "show_leaderboard" }
  | { type: "reset_session" };
