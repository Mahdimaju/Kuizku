import test from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_QUESTIONS } from "./questions-public";
import { SERVER_ANSWERS } from "./questions-server";
import {
  buildDistribution,
  buildLeaderboard,
  calculatePoints,
  findHardestQuestion,
} from "./scoring";
import { createMemoryStore } from "./store";

test("PUBLIC_QUESTIONS exposes 5 questions without leaking answer keys", () => {
  assert.equal(PUBLIC_QUESTIONS.length, 5);
  assert.equal(SERVER_ANSWERS.length, 5);
  for (const q of PUBLIC_QUESTIONS) {
    assert.equal(q.choices.length, 4);
    assert.equal("correctIndex" in q, false);
    assert.equal(q.prompt.includes("\u2014"), false);
  }
});

test("calculatePoints rewards accuracy and clamps server-clock speed bonus", () => {
  assert.equal(calculatePoints(false, 2000, 35), 0);
  assert.equal(calculatePoints(true, 0, 35), 1000);
  assert.equal(calculatePoints(true, 35000, 35), 500);
  assert.equal(calculatePoints(true, 999999, 35), 500);
  const mid = calculatePoints(true, 17500, 35);
  assert.ok(mid > 700 && mid < 800, `expected mid score ~750, got ${mid}`);
});

test("buildDistribution, buildLeaderboard, and findHardestQuestion aggregate accurately", () => {
  const players = [
    { id: "p1", sessionId: "s1", name: "Rina", createdAt: "2026-12-13T00:00:00Z" },
    { id: "p2", sessionId: "s1", name: "Budi", createdAt: "2026-12-13T00:00:01Z" },
  ];
  const answers = [
    {
      id: "a1",
      sessionId: "s1",
      playerId: "p1",
      questionIndex: 0,
      choiceIndex: 1,
      isCorrect: true,
      points: 920,
      createdAt: "2026-12-13T00:00:05Z",
    },
    {
      id: "a2",
      sessionId: "s1",
      playerId: "p2",
      questionIndex: 0,
      choiceIndex: 0,
      isCorrect: false,
      points: 0,
      createdAt: "2026-12-13T00:00:04Z",
    },
    {
      id: "a3",
      sessionId: "s1",
      playerId: "p1",
      questionIndex: 3,
      choiceIndex: 0,
      isCorrect: false,
      points: 0,
      createdAt: "2026-12-13T00:01:00Z",
    },
    {
      id: "a4",
      sessionId: "s1",
      playerId: "p2",
      questionIndex: 3,
      choiceIndex: 0,
      isCorrect: false,
      points: 0,
      createdAt: "2026-12-13T00:01:02Z",
    },
  ];

  assert.deepEqual(buildDistribution(answers, 0), [1, 1, 0, 0]);
  const board = buildLeaderboard(players, answers);
  assert.equal(board[0].name, "Rina");
  assert.equal(board[0].totalPoints, 920);
  assert.equal(board[0].correctCount, 1);
  assert.equal(board[1].name, "Budi");

  const hardest = findHardestQuestion(answers);
  assert.equal(hardest?.questionIndex, 3);
  assert.equal(hardest?.accuracyPercent, 0);
});

test("QuizStore enforces phase, rejects duplicate answers, and rotates session on reset", async () => {
  const store = createMemoryStore();
  const initialState = await store.getState();
  assert.equal(initialState.phase, "lobby");

  const joined = await store.joinPlayer("  Nadia  ");
  assert.equal(joined.name, "Nadia");

  // Reject answer before quiz starts
  await assert.rejects(
    () => store.submitAnswer(joined.id, 0, 1),
    /belum dibuka/i
  );

  // Start question 0
  await store.hostAction({ type: "start_question", questionIndex: 0 });
  const saved = await store.submitAnswer(joined.id, 0, 1);
  assert.equal(saved.saved, true);

  // Reject wrong question index
  await assert.rejects(
    () => store.submitAnswer(joined.id, 2, 0),
    /tidak sesuai/i
  );

  // Reject duplicate submission on same question
  await assert.rejects(
    () => store.submitAnswer(joined.id, 0, 2),
    /sudah dikirim/i
  );

  // Summary hides score before leaderboard
  const beforeBoard = await store.getPlayerSummary(joined.id);
  assert.equal(beforeBoard.leaderboardReady, false);
  assert.equal(beforeBoard.score, null);

  // Lock for PPT and move to leaderboard
  await store.hostAction({ type: "lock_ppt" });
  await store.hostAction({ type: "show_leaderboard" });
  const afterBoard = await store.getPlayerSummary(joined.id);
  assert.equal(afterBoard.leaderboardReady, true);
  assert.equal(afterBoard.correctCount, 1);
  assert.equal(afterBoard.rank, 1);
  assert.ok((afterBoard.score ?? 0) >= 500);

  // Reset rotates sessionId and clears players
  await store.hostAction({ type: "reset_session" });
  const resetState = await store.getState();
  assert.equal(resetState.phase, "lobby");
  assert.notEqual(resetState.sessionId, initialState.sessionId);
});
