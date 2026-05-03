export type MatchStatus = "waiting" | "active" | "finished";

export type BoardCellState = {
  value: number;
  claimedByPlayerId: string | null;
};

export type PlayerRuntimeState = {
  playerId: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  nextTarget: number;
  errors: number;
  finishedAt: string | null;
};

export type MatchRuntimeState = {
  sessionId: string;
  code: string;
  boardSize: number;
  status: MatchStatus;
  board: BoardCellState[];
  players: PlayerRuntimeState[];
  winnerPlayerId: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type AttemptResolution = {
  accepted: boolean;
  expectedNumber: number;
  selectedNumber: number;
  isCorrect: boolean;
  playerFinished: boolean;
  matchFinished: boolean;
  message: string;
};

export function generateBoard(boardSize: number) {
  const values = Array.from({ length: boardSize * boardSize }, (_, index) => index + 1);

  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }

  return values;
}

export function createBoardState(numbers: number[]) {
  return numbers.map((value) => ({
    value,
    claimedByPlayerId: null,
  }));
}

export function startMatch(state: MatchRuntimeState): MatchRuntimeState {
  if (state.status !== "waiting") {
    throw new Error("Only waiting sessions can be started.");
  }

  return {
    ...state,
    status: "active",
    startedAt: new Date().toISOString(),
  };
}

export function resolveAttempt(
  state: MatchRuntimeState,
  playerId: string,
  selectedNumber: number,
): { state: MatchRuntimeState; resolution: AttemptResolution } {
  if (state.status !== "active") {
    return {
      state,
      resolution: {
        accepted: false,
        expectedNumber: -1,
        selectedNumber,
        isCorrect: false,
        playerFinished: false,
        matchFinished: false,
        message: "Match is not active.",
      },
    };
  }

  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    return {
      state,
      resolution: {
        accepted: false,
        expectedNumber: -1,
        selectedNumber,
        isCorrect: false,
        playerFinished: false,
        matchFinished: false,
        message: "Player is not part of this session.",
      },
    };
  }

  if (player.finishedAt) {
    return {
      state,
      resolution: {
        accepted: false,
        expectedNumber: player.nextTarget,
        selectedNumber,
        isCorrect: false,
        playerFinished: true,
        matchFinished: false,
        message: "Player already finished the sequence.",
      },
    };
  }

  const totalCount = state.board.length;
  const expectedNumber = player.nextTarget;

  if (selectedNumber !== expectedNumber) {
    const nextState = {
      ...state,
      players: state.players.map((entry) =>
        entry.playerId === playerId ? { ...entry, errors: entry.errors + 1 } : entry,
      ),
    };

    return {
      state: nextState,
      resolution: {
        accepted: true,
        expectedNumber,
        selectedNumber,
        isCorrect: false,
        playerFinished: false,
        matchFinished: false,
        message: `${player.name} missed ${expectedNumber}.`,
      },
    };
  }

  const nextTarget = expectedNumber + 1;
  const finished = nextTarget > totalCount;
  const finishedAt = finished ? new Date().toISOString() : null;

  const nextPlayers = state.players.map((entry) =>
    entry.playerId === playerId
      ? {
          ...entry,
          nextTarget,
          finishedAt,
        }
      : entry,
  );

  const nextBoard = state.board.map((cell) =>
    cell.value === selectedNumber && cell.claimedByPlayerId === null
      ? { ...cell, claimedByPlayerId: playerId }
      : cell,
  );

  const matchFinished = finished;
  const nextState: MatchRuntimeState = {
    ...state,
    board: nextBoard,
    players: nextPlayers,
    status: matchFinished ? "finished" : state.status,
    winnerPlayerId: matchFinished ? playerId : state.winnerPlayerId,
    finishedAt: matchFinished ? new Date().toISOString() : state.finishedAt,
  };

  return {
    state: nextState,
    resolution: {
      accepted: true,
      expectedNumber,
      selectedNumber,
      isCorrect: true,
      playerFinished: finished,
      matchFinished,
      message: matchFinished
        ? `${player.name} finished the board first.`
        : `${player.name} found ${selectedNumber}.`,
    },
  };
}
