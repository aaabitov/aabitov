import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "../../db/client";
import {
  gamePlayers,
  gameSessions,
  matchAttempts,
  user,
  userRatings,
} from "../../db/schema";
import {
  createBoardState,
  generateBoard,
  resolveAttempt,
  startMatch,
  type MatchRuntimeState,
} from "../domain/schulte";

const PLAYER_COLORS = ["#156f5f", "#b33a2b", "#2b65b3", "#9c6d17"];

type Viewer = {
  id: string;
  name: string;
  email: string;
};

type SessionSummary = {
  sessionId: string;
  code: string;
  boardSize: number;
  playerCount: number;
  maxPlayers: number;
  status: string;
};

type HistoryItem = {
  sessionId: string;
  code: string;
  boardSize: number;
  winnerName: string | null;
  finishedAt: string | null;
};

type RatingItem = {
  userId: string;
  name: string;
  rating: number;
  wins: number;
  losses: number;
};

export type SessionStateView = {
  sessionId: string;
  code: string;
  boardSize: number;
  status: string;
  winnerPlayerId: string | null;
  board: Array<{ value: number; claimedByPlayerId: string | null; claimedColor: string | null }>;
  players: Array<{
    playerId: string;
    userId: string | null;
    name: string;
    color: string;
    nextTarget: number;
    errors: number;
    isBot: boolean;
    finishedAt: string | null;
  }>;
};

type SessionRecord = {
  runtime: MatchRuntimeState;
  maxPlayers: number;
  botTimer: NodeJS.Timeout | null;
};

type RealtimeEvent = {
  type: "session-state" | "attempt" | "match-finished";
  state: SessionStateView;
  message?: string;
};

export class GameSessionService {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly listeners = new Set<(sessionId: string, event: RealtimeEvent) => void>();

  async createSession(
    viewer: Viewer,
    input: { boardSize: number; maxPlayers: number; vsBot: boolean },
  ) {
    const now = new Date();
    const sessionId = nanoid();
    const code = randomCode();
    const numbers = generateBoard(input.boardSize);
    const creatorPlayerId = nanoid();

    const runtime: MatchRuntimeState = {
      sessionId,
      code,
      boardSize: input.boardSize,
      status: "waiting",
      board: createBoardState(numbers),
      players: [
        {
          playerId: creatorPlayerId,
          userId: viewer.id,
          name: viewer.name,
          color: PLAYER_COLORS[0],
          isBot: false,
          nextTarget: 1,
          errors: 0,
          finishedAt: null,
        },
      ],
      winnerPlayerId: null,
      createdAt: now.toISOString(),
      startedAt: null,
      finishedAt: null,
    };

    await db.insert(gameSessions).values({
      id: sessionId,
      code,
      createdByUserId: viewer.id,
      status: runtime.status,
      boardSize: input.boardSize,
      boardNumbers: JSON.stringify(numbers),
      maxPlayers: input.maxPlayers,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(gamePlayers).values({
      id: creatorPlayerId,
      sessionId,
      userId: viewer.id,
      displayName: viewer.name,
      color: PLAYER_COLORS[0],
      isBot: false,
      nextTarget: 1,
      errors: 0,
      joinedAt: now,
    });

    this.sessions.set(sessionId, {
      runtime,
      maxPlayers: input.maxPlayers,
      botTimer: null,
    });

    if (input.vsBot) {
      await this.addBot(sessionId);
    }

    return {
      sessionId,
      code,
    };
  }

  async joinSession(viewer: Viewer, code: string) {
    const row = await db.query.gameSessions.findFirst({
      where: eq(gameSessions.code, code),
    });

    if (!row) {
      throw new Error("Session not found.");
    }

    const record = await this.ensureSessionLoaded(row.id);

    if (record.runtime.status !== "waiting") {
      throw new Error("Session already started.");
    }

    const existing = record.runtime.players.find((player) => player.userId === viewer.id);
    if (existing) {
      return { sessionId: row.id, playerId: existing.playerId };
    }

    if (record.runtime.players.length >= record.maxPlayers) {
      throw new Error("Session is already full.");
    }

    const playerId = nanoid();
    const joinedAt = new Date();
    const color = PLAYER_COLORS[record.runtime.players.length % PLAYER_COLORS.length];

    record.runtime.players.push({
      playerId,
      userId: viewer.id,
      name: viewer.name,
      color,
      isBot: false,
      nextTarget: 1,
      errors: 0,
      finishedAt: null,
    });

    await db.insert(gamePlayers).values({
      id: playerId,
      sessionId: row.id,
      userId: viewer.id,
      displayName: viewer.name,
      color,
      isBot: false,
      nextTarget: 1,
      errors: 0,
      joinedAt,
    });

    await db
      .update(gameSessions)
      .set({ updatedAt: joinedAt })
      .where(eq(gameSessions.id, row.id));

    return { sessionId: row.id, playerId };
  }

  async startSession(viewerId: string, sessionId: string) {
    const record = await this.ensureSessionLoaded(sessionId);
    const dbSession = await db.query.gameSessions.findFirst({
      where: eq(gameSessions.id, sessionId),
    });

    if (!dbSession) {
      throw new Error("Session not found.");
    }

    if (dbSession.createdByUserId !== viewerId) {
      throw new Error("Only the creator can start the session.");
    }

    if (record.runtime.players.length < 2) {
      throw new Error("At least two players are required.");
    }

    record.runtime = startMatch(record.runtime);

    await db
      .update(gameSessions)
      .set({
        status: record.runtime.status,
        startedAt: new Date(record.runtime.startedAt ?? Date.now()),
        updatedAt: new Date(),
      })
      .where(eq(gameSessions.id, sessionId));

    if (record.runtime.players.some((player) => player.isBot)) {
      this.scheduleBotTurn(sessionId);
    }

    const state = this.toSessionStateView(record.runtime);
    this.emit(sessionId, {
      type: "session-state",
      state,
      message: "Match started.",
    });

    return state;
  }

  async submitAttempt(sessionId: string, actorUserId: string, selectedNumber: number) {
    const record = await this.ensureSessionLoaded(sessionId);
    const player = record.runtime.players.find((entry) => entry.userId === actorUserId);

    if (!player) {
      throw new Error("Player does not belong to this session.");
    }

    const { state: nextRuntimeState, resolution } = resolveAttempt(
      record.runtime,
      player.playerId,
      selectedNumber,
    );
    record.runtime = nextRuntimeState;

    await db.insert(matchAttempts).values({
      id: nanoid(),
      sessionId,
      playerId: player.playerId,
      expectedNumber: resolution.expectedNumber,
      selectedNumber,
      isCorrect: resolution.isCorrect,
      happenedAt: new Date(),
    });

    const updatedPlayer = record.runtime.players.find((entry) => entry.playerId === player.playerId);

    await db
      .update(gamePlayers)
      .set({
        nextTarget: updatedPlayer?.nextTarget ?? player.nextTarget,
        errors: updatedPlayer?.errors ?? player.errors,
        finishedAt: updatedPlayer?.finishedAt ? new Date(updatedPlayer.finishedAt) : null,
      })
      .where(eq(gamePlayers.id, player.playerId));

    const stateView = this.toSessionStateView(record.runtime);

    if (resolution.matchFinished) {
      await this.finishMatch(record.runtime);
    } else if (record.runtime.players.some((entry) => entry.isBot)) {
      this.scheduleBotTurn(sessionId);
    }

    this.emit(sessionId, {
      type: resolution.matchFinished ? "match-finished" : "attempt",
      state: stateView,
      message: resolution.message,
    });

    return {
      state: stateView,
      resolution,
    };
  }

  async getSessionState(sessionId: string, viewerId: string) {
    const record = await this.ensureSessionLoaded(sessionId);
    const hasPlayer = record.runtime.players.some(
      (player) => player.userId === viewerId || player.isBot,
    );

    if (!hasPlayer) {
      throw new Error("Viewer is not a participant.");
    }

    return this.toSessionStateView(record.runtime);
  }

  async listOpenSessions(): Promise<SessionSummary[]> {
    const rows = await db
      .select({
        sessionId: gameSessions.id,
        code: gameSessions.code,
        boardSize: gameSessions.boardSize,
        maxPlayers: gameSessions.maxPlayers,
        status: gameSessions.status,
        playerCount: sql<number>`(
          SELECT COUNT(*)
          FROM game_players gp
          WHERE gp.session_id = ${gameSessions.id}
        )`,
      })
      .from(gameSessions)
      .where(eq(gameSessions.status, "waiting"))
      .orderBy(desc(gameSessions.createdAt));

    return rows;
  }

  async listHistory(): Promise<HistoryItem[]> {
    const rows = await db
      .select({
        sessionId: gameSessions.id,
        code: gameSessions.code,
        boardSize: gameSessions.boardSize,
        winnerPlayerId: gameSessions.winnerPlayerId,
        finishedAt: gameSessions.finishedAt,
      })
      .from(gameSessions)
      .where(eq(gameSessions.status, "finished"))
      .orderBy(desc(gameSessions.finishedAt));

    const playerIds = rows
      .map((row) => row.winnerPlayerId)
      .filter((value): value is string => Boolean(value));

    const winners = playerIds.length
      ? await db
          .select({
            id: gamePlayers.id,
            displayName: gamePlayers.displayName,
          })
          .from(gamePlayers)
          .where(inArray(gamePlayers.id, playerIds))
      : [];

    return rows.map((row) => ({
      sessionId: row.sessionId,
      code: row.code,
      boardSize: row.boardSize,
      winnerName:
        winners.find((winner) => winner.id === row.winnerPlayerId)?.displayName ?? null,
      finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    }));
  }

  async listRatings(): Promise<RatingItem[]> {
    const rows = await db
      .select({
        userId: user.id,
        name: user.name,
        rating: userRatings.rating,
        wins: userRatings.wins,
        losses: userRatings.losses,
      })
      .from(userRatings)
      .innerJoin(user, eq(user.id, userRatings.userId))
      .orderBy(desc(userRatings.rating));

    return rows;
  }

  subscribe(listener: (sessionId: string, event: RealtimeEvent) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async addBot(sessionId: string) {
    const record = await this.ensureSessionLoaded(sessionId);
    const botId = nanoid();
    const joinedAt = new Date();
    const color = PLAYER_COLORS[record.runtime.players.length % PLAYER_COLORS.length];

    record.runtime.players.push({
      playerId: botId,
      userId: null,
      name: "Bot",
      color,
      isBot: true,
      nextTarget: 1,
      errors: 0,
      finishedAt: null,
    });

    await db.insert(gamePlayers).values({
      id: botId,
      sessionId,
      userId: null,
      displayName: "Bot",
      color,
      isBot: true,
      nextTarget: 1,
      errors: 0,
      joinedAt,
    });
  }

  private scheduleBotTurn(sessionId: string) {
    const record = this.sessions.get(sessionId);
    if (!record || record.runtime.status !== "active") {
      return;
    }

    const bot = record.runtime.players.find((player) => player.isBot && !player.finishedAt);
    if (!bot) {
      return;
    }

    if (record.botTimer) {
      clearTimeout(record.botTimer);
    }

    record.botTimer = setTimeout(async () => {
      const shouldMiss = Math.random() < 0.16;
      const target = bot.nextTarget;
      const selectedNumber = shouldMiss
        ? Math.max(1, Math.min(record.runtime.board.length, target + 1))
        : target;

      const { state, resolution } = resolveAttempt(record.runtime, bot.playerId, selectedNumber);
      record.runtime = state;

      await db.insert(matchAttempts).values({
        id: nanoid(),
        sessionId,
        playerId: bot.playerId,
        expectedNumber: resolution.expectedNumber,
        selectedNumber,
        isCorrect: resolution.isCorrect,
        happenedAt: new Date(),
      });

      const updatedBot = record.runtime.players.find((player) => player.playerId === bot.playerId);
      if (updatedBot) {
        await db
          .update(gamePlayers)
          .set({
            nextTarget: updatedBot.nextTarget,
            errors: updatedBot.errors,
            finishedAt: updatedBot.finishedAt ? new Date(updatedBot.finishedAt) : null,
          })
          .where(eq(gamePlayers.id, updatedBot.playerId));
      }

      if (resolution.matchFinished) {
        await this.finishMatch(record.runtime);
      } else {
        this.scheduleBotTurn(sessionId);
      }

      this.emit(sessionId, {
        type: resolution.matchFinished ? "match-finished" : "attempt",
        state: this.toSessionStateView(record.runtime),
        message: resolution.message,
      });
    }, 600 + Math.floor(Math.random() * 1000));
  }

  private async finishMatch(runtime: MatchRuntimeState) {
    const finishedAt = runtime.finishedAt ? new Date(runtime.finishedAt) : new Date();

    await db
      .update(gameSessions)
      .set({
        status: runtime.status,
        winnerPlayerId: runtime.winnerPlayerId,
        finishedAt,
        updatedAt: new Date(),
      })
      .where(eq(gameSessions.id, runtime.sessionId));

    const humanPlayers = runtime.players.filter((player) => !player.isBot && player.userId);
    const winner = humanPlayers.find((player) => player.playerId === runtime.winnerPlayerId) ?? null;

    for (const player of humanPlayers) {
      const current = await db.query.userRatings.findFirst({
        where: eq(userRatings.userId, player.userId!),
      });

      const wins = (current?.wins ?? 0) + (winner?.playerId === player.playerId ? 1 : 0);
      const losses = (current?.losses ?? 0) + (winner?.playerId === player.playerId ? 0 : 1);
      const ratingDelta = winner?.playerId === player.playerId ? 16 : -8;

      await db
        .insert(userRatings)
        .values({
          userId: player.userId!,
          rating: 1000 + ratingDelta,
          wins,
          losses,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userRatings.userId,
          set: {
            rating: (current?.rating ?? 1000) + ratingDelta,
            wins,
            losses,
            updatedAt: new Date(),
          },
        });
    }
  }

  private async ensureSessionLoaded(sessionId: string): Promise<SessionRecord> {
    const cached = this.sessions.get(sessionId);
    if (cached) {
      return cached;
    }

    const dbSession = await db.query.gameSessions.findFirst({
      where: eq(gameSessions.id, sessionId),
    });

    if (!dbSession) {
      throw new Error("Session not found.");
    }

    const dbPlayers = await db.query.gamePlayers.findMany({
      where: eq(gamePlayers.sessionId, sessionId),
      orderBy: (table, { asc }) => [asc(table.joinedAt)],
    });

    const boardNumbers = JSON.parse(dbSession.boardNumbers) as number[];
    const runtime: MatchRuntimeState = {
      sessionId: dbSession.id,
      code: dbSession.code,
      boardSize: dbSession.boardSize,
      status: dbSession.status as MatchRuntimeState["status"],
      board: createBoardState(boardNumbers),
      players: dbPlayers.map((player) => ({
        playerId: player.id,
        userId: player.userId,
        name: player.displayName,
        color: player.color,
        isBot: player.isBot,
        nextTarget: player.nextTarget,
        errors: player.errors,
        finishedAt: player.finishedAt ? player.finishedAt.toISOString() : null,
      })),
      winnerPlayerId: dbSession.winnerPlayerId,
      createdAt: dbSession.createdAt.toISOString(),
      startedAt: dbSession.startedAt ? dbSession.startedAt.toISOString() : null,
      finishedAt: dbSession.finishedAt ? dbSession.finishedAt.toISOString() : null,
    };

    const attempts = await db.query.matchAttempts.findMany({
      where: and(eq(matchAttempts.sessionId, sessionId), eq(matchAttempts.isCorrect, true)),
      orderBy: (table, { asc }) => [asc(table.happenedAt)],
    });

    for (const attempt of attempts) {
      const cell = runtime.board.find((entry) => entry.value === attempt.selectedNumber);
      if (cell && cell.claimedByPlayerId === null) {
        cell.claimedByPlayerId = attempt.playerId;
      }
    }

    const record = {
      runtime,
      maxPlayers: dbSession.maxPlayers,
      botTimer: null,
    };

    this.sessions.set(sessionId, record);
    return record;
  }

  private toSessionStateView(runtime: MatchRuntimeState): SessionStateView {
    return {
      sessionId: runtime.sessionId,
      code: runtime.code,
      boardSize: runtime.boardSize,
      status: runtime.status,
      winnerPlayerId: runtime.winnerPlayerId,
      board: runtime.board.map((cell) => ({
        value: cell.value,
        claimedByPlayerId: cell.claimedByPlayerId,
        claimedColor:
          runtime.players.find((player) => player.playerId === cell.claimedByPlayerId)?.color ??
          null,
      })),
      players: runtime.players.map((player) => ({
        playerId: player.playerId,
        userId: player.userId,
        name: player.name,
        color: player.color,
        nextTarget: player.nextTarget,
        errors: player.errors,
        isBot: player.isBot,
        finishedAt: player.finishedAt,
      })),
    };
  }

  private emit(sessionId: string, event: RealtimeEvent) {
    for (const listener of this.listeners) {
      listener(sessionId, event);
    }
  }
}

export const gameSessionService = new GameSessionService();

function randomCode() {
  return nanoid(6).toUpperCase();
}
