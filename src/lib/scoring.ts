import { PUBLIC_QUESTIONS } from "./questions-public";
import type {
  AnswerRecord,
  HardestQuestionSummary,
  LeaderboardEntry,
  PlayerRecord,
} from "./types";

export function calculatePoints(
  isCorrect: boolean,
  elapsedMs: number,
  durationSec: number
): number {
  if (!isCorrect) return 0;
  const maxMs = Math.max(durationSec * 1000, 1000);
  const clamped = Math.min(Math.max(elapsedMs, 0), maxMs);
  const speedRatio = 1 - clamped / maxMs;
  return Math.round(500 + speedRatio * 500);
}

export function buildDistribution(
  answers: AnswerRecord[],
  questionIndex: number
): number[] {
  const counts = [0, 0, 0, 0];
  for (const a of answers) {
    if (a.questionIndex === questionIndex && a.choiceIndex >= 0 && a.choiceIndex <= 3) {
      counts[a.choiceIndex] += 1;
    }
  }
  return counts;
}

export function buildLeaderboard(
  players: PlayerRecord[],
  answers: AnswerRecord[]
): LeaderboardEntry[] {
  const scoreMap = new Map<
    string,
    { totalPoints: number; correctCount: number; answeredCount: number }
  >();

  for (const p of players) {
    scoreMap.set(p.id, { totalPoints: 0, correctCount: 0, answeredCount: 0 });
  }

  for (const a of answers) {
    const entry = scoreMap.get(a.playerId);
    if (!entry) continue;
    entry.totalPoints += a.points;
    entry.answeredCount += 1;
    if (a.isCorrect) entry.correctCount += 1;
  }

  const sorted = players
    .map((p) => {
      const stats = scoreMap.get(p.id) ?? {
        totalPoints: 0,
        correctCount: 0,
        answeredCount: 0,
      };
      return {
        playerId: p.id,
        name: p.name,
        totalPoints: stats.totalPoints,
        correctCount: stats.correctCount,
        answeredCount: stats.answeredCount,
        createdAt: p.createdAt,
      };
    })
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.createdAt.localeCompare(b.createdAt);
    });

  return sorted.map((item, idx) => ({
    playerId: item.playerId,
    name: item.name,
    totalPoints: item.totalPoints,
    correctCount: item.correctCount,
    answeredCount: item.answeredCount,
    rank: idx + 1,
  }));
}

export function findHardestQuestion(
  answers: AnswerRecord[]
): HardestQuestionSummary | null {
  let hardest: HardestQuestionSummary | null = null;

  for (const q of PUBLIC_QUESTIONS) {
    const qAnswers = answers.filter((a) => a.questionIndex === q.index);
    if (qAnswers.length === 0) continue;
    const correctAnswers = qAnswers.filter((a) => a.isCorrect).length;
    const accuracyPercent = Math.round((correctAnswers / qAnswers.length) * 100);

    if (
      !hardest ||
      accuracyPercent < hardest.accuracyPercent ||
      (accuracyPercent === hardest.accuracyPercent &&
        qAnswers.length > hardest.totalAnswers)
    ) {
      hardest = {
        questionIndex: q.index,
        topic: q.topic,
        totalAnswers: qAnswers.length,
        correctAnswers,
        accuracyPercent,
      };
    }
  }

  return hardest;
}
