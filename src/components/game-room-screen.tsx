"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/components/providers";
import type { SessionStateView } from "@/server/services/game-session-service";

type LiveSessionState = SessionStateView;
type BoardCell = LiveSessionState["board"][number];

export function GameRoomScreen({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { data: session, isPending, refetch } = authClient.useSession();
  const [liveState, setLiveState] = useState<LiveSessionState | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  const activeSocketSessionRef = useRef<string | null>(null);

  const startSession = trpc.lobby.startSession.useMutation();
  const stateQuery = trpc.lobby.getSessionState.useMutation();

  const selectedPlayer = useMemo(() => {
    if (!liveState || !session?.user) {
      return null;
    }

    return liveState.players.find((player) => player.userId === session.user.id) ?? null;
  }, [liveState, session?.user]);

  useEffect(() => {
    if (!sessionId || !session?.user) {
      return;
    }

    if (activeSocketSessionRef.current === sessionId && wsRef.current) {
      return;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
      activeSocketSessionRef.current = null;
    }

    const wsUrlBase = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001/ws";
    const ws = new WebSocket(`${wsUrlBase}?sessionId=${sessionId}`);
    wsRef.current = ws;
    activeSocketSessionRef.current = sessionId;

    ws.onmessage = (event) => {
      const payload = JSON.parse(event.data) as
        | { type: "session-state"; state: LiveSessionState }
        | { type: "attempt"; state: LiveSessionState; message: string }
        | { type: "match-finished"; state: LiveSessionState; message: string }
        | { type: "error"; message: string };

      if (payload.type === "error") {
        setStatusMessage(payload.message);
        return;
      }

      setLiveState(payload.state);
      setStatusMessage(payload.type === "session-state" ? "" : payload.message);
    };

    ws.onerror = () => {
      setStatusMessage("Realtime connection failed.");
    };

    return () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
        activeSocketSessionRef.current = null;
        ws.close();
      }
    };
  }, [sessionId, session?.user?.id]);

  useEffect(() => {
    if (!session?.user) {
      return;
    }

    void stateQuery
      .mutateAsync({ sessionId })
      .then((state) => {
        setLiveState(state);
      })
      .catch((error) => {
        setStatusMessage(error instanceof Error ? error.message : "Unable to load room.");
      });
  }, [session?.user?.id, sessionId]);

  function submitNumber(cell: BoardCell) {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    wsRef.current.send(
      JSON.stringify({
        type: "submit-attempt",
        sessionId,
        selectedNumber: cell.value,
      }),
    );
  }

  async function handleStartSession() {
    try {
      await startSession.mutateAsync({ sessionId });
      setStatusMessage("Match started.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Unable to start match.");
    }
  }

  if (!isPending && !session?.user) {
    router.replace("/");
    return null;
  }

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="eyebrow">Game room</div>
        <h1>Shared board, personal sequence, one winner.</h1>
        <p>
          Watch the room state live, track each player&apos;s target and mistakes, and
          play directly on the synchronized board.
        </p>
      </section>

      <div className="topbar">
        <div className="row">
          <Link className="text-link" href="/lobby">
            Lobby
          </Link>
        </div>

        {session?.user ? (
          <div className="row">
            <span className="pill">{session.user.name}</span>
            <button
              className="btn btn-secondary"
              onClick={async () => {
                if (wsRef.current) {
                  wsRef.current.close();
                  wsRef.current = null;
                  activeSocketSessionRef.current = null;
                }
                await authClient.signOut();
                await refetch();
                router.replace("/");
              }}
            >
              Sign out
            </button>
          </div>
        ) : null}
      </div>

      <div className="dashboard-grid">
        <aside className="stack">
          <section className="panel">
            <div className="panel-body stack">
              <h2 className="section-title">Room status</h2>
              <div className="pill">Session ID {sessionId}</div>
              <div className="muted">
                Code {liveState?.code ?? "..."} • Status {liveState?.status ?? "loading"}
              </div>
              <div className="muted">
                Target {selectedPlayer?.nextTarget ?? "-"} • Errors{" "}
                {selectedPlayer?.errors ?? "-"}
              </div>
              <button
                className="btn btn-primary"
                disabled={!liveState || liveState.status !== "waiting"}
                onClick={handleStartSession}
              >
                Start match
              </button>
              <div className="status">{statusMessage}</div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-body stack">
              <h2 className="section-title">Players</h2>
              <div className="players">
                {(liveState?.players ?? []).map((player) => (
                  <div className="player-card" key={player.playerId}>
                    <div className="player-meta">
                      <span className="swatch" style={{ background: player.color }} />
                      <div>
                        <div>{player.name}</div>
                        <div className="muted">
                          target {player.nextTarget} • errors {player.errors}
                        </div>
                      </div>
                    </div>
                    {player.isBot ? <span className="pill">bot</span> : null}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </aside>

        <section className="stack">
          <section className="panel">
            <div className="panel-body stack">
              <div className="split">
                <h2 className="section-title">Board</h2>
                {liveState?.winnerPlayerId ? (
                  <span className="pill">
                    Winner{" "}
                    {liveState.players.find((player) => player.playerId === liveState.winnerPlayerId)
                      ?.name ?? "unknown"}
                  </span>
                ) : null}
              </div>

              {liveState ? (
                <div
                  className="board"
                  style={{
                    gridTemplateColumns: `repeat(${liveState.boardSize}, minmax(0, 1fr))`,
                  }}
                >
                  {liveState.board.map((cell) => (
                    <button
                      className="board-cell"
                      key={cell.value}
                      onClick={() => submitNumber(cell)}
                      style={{
                        background: cell.claimedColor ?? "rgba(255,255,255,0.72)",
                        color: cell.claimedColor ? "white" : "var(--ink)",
                      }}
                    >
                      {cell.value}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="muted">Loading room state...</div>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-body stack">
              <h2 className="section-title">Live summary</h2>
              <div className="card split">
                <div>
                  <strong>Board size</strong>
                  <div className="muted">
                    {liveState ? `${liveState.boardSize}x${liveState.boardSize}` : "-"}
                  </div>
                </div>
                <div>
                  <strong>Players</strong>
                  <div className="muted">{liveState?.players.length ?? 0}</div>
                </div>
                <div>
                  <strong>Claimed cells</strong>
                  <div className="muted">
                    {liveState?.board.filter((cell) => cell.claimedByPlayerId).length ?? 0}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}
