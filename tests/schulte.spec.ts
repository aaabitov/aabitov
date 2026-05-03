import { describe, expect, it } from "vitest";
import {
  createBoardState,
  resolveAttempt,
  startMatch,
  type MatchRuntimeState,
} from "../src/server/domain/schulte";

function makeState(): MatchRuntimeState {
  return {
    sessionId: "session-1",
    code: "ABC123",
    boardSize: 2,
    status: "waiting",
    board: createBoardState([1, 2, 3, 4]),
    players: [
      {
        playerId: "p1",
        userId: "u1",
        name: "Alice",
        color: "#156f5f",
        isBot: false,
        nextTarget: 1,
        errors: 0,
        finishedAt: null,
      },
      {
        playerId: "p2",
        userId: "u2",
        name: "Bob",
        color: "#b33a2b",
        isBot: false,
        nextTarget: 1,
        errors: 0,
        finishedAt: null,
      },
    ],
    winnerPlayerId: null,
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
  };
}

describe("schulte engine", () => {
  it("marks the first correct player as claimant", () => {
    const active = startMatch(makeState());
    const first = resolveAttempt(active, "p1", 1);
    const second = resolveAttempt(first.state, "p2", 1);

    expect(first.state.board.find((cell) => cell.value === 1)?.claimedByPlayerId).toBe("p1");
    expect(second.state.board.find((cell) => cell.value === 1)?.claimedByPlayerId).toBe("p1");
    expect(second.state.players.find((player) => player.playerId === "p2")?.nextTarget).toBe(2);
  });

  it("increments errors on incorrect attempts", () => {
    const active = startMatch(makeState());
    const result = resolveAttempt(active, "p1", 3);

    expect(result.resolution.isCorrect).toBe(false);
    expect(result.state.players.find((player) => player.playerId === "p1")?.errors).toBe(1);
    expect(result.state.players.find((player) => player.playerId === "p1")?.nextTarget).toBe(1);
  });

  it("finishes the match when a player completes the sequence first", () => {
    let state = startMatch(makeState());
    state = resolveAttempt(state, "p1", 1).state;
    state = resolveAttempt(state, "p1", 2).state;
    state = resolveAttempt(state, "p1", 3).state;
    const last = resolveAttempt(state, "p1", 4);

    expect(last.state.status).toBe("finished");
    expect(last.state.winnerPlayerId).toBe("p1");
    expect(last.resolution.matchFinished).toBe(true);
  });
});
