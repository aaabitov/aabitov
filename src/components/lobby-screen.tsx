"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/components/providers";
import { useState } from "react";

export function LobbyScreen() {
  const router = useRouter();
  const { data: session, isPending, refetch } = authClient.useSession();
  const [createForm, setCreateForm] = useState({
    boardSize: 5,
    maxPlayers: 2,
    vsBot: false,
  });
  const [joinCode, setJoinCode] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const lobbyQuery = trpc.lobby.listOpenSessions.useQuery(undefined, {
    enabled: Boolean(session?.user),
    refetchInterval: 3_000,
  });
  const historyQuery = trpc.lobby.listHistory.useQuery(undefined, {
    enabled: Boolean(session?.user),
  });
  const ratingsQuery = trpc.lobby.listRatings.useQuery(undefined, {
    enabled: Boolean(session?.user),
  });
  const createSession = trpc.lobby.createSession.useMutation();
  const joinSession = trpc.lobby.joinSession.useMutation();

  async function handleCreateSession() {
    try {
      const created = await createSession.mutateAsync(createForm);
      router.push(`/game/${created.sessionId}`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Unable to create session.");
    }
  }

  async function handleJoinSession(code: string) {
    try {
      const joined = await joinSession.mutateAsync({ code });
      router.push(`/game/${joined.sessionId}`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Unable to join session.");
    }
  }

  if (!isPending && !session?.user) {
    router.replace("/");
    return null;
  }

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="eyebrow">Lobby</div>
        <h1>Create a room or drop into an open one.</h1>
        <p>
          Configure a board, invite up to four players, or search existing sessions by
          code. Historical matches and ratings stay visible here.
        </p>
      </section>

      <div className="topbar">
        <div className="row">
          <span className="text-link">Lobby</span>
        </div>

        {session?.user ? (
          <div className="row">
            <span className="pill">{session.user.name}</span>
            <button
              className="btn btn-secondary"
              onClick={async () => {
                await authClient.signOut();
                await refetch();
                router.replace("/");
              }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <span className="muted">Checking session...</span>
        )}
      </div>

      <div className="dashboard-grid">
          <aside className="stack">
            <section className="panel">
              <div className="panel-body stack">
                <h2 className="section-title">Create session</h2>

                <div className="field">
                  <label htmlFor="board-size">Board size</label>
                  <input
                    id="board-size"
                    type="number"
                    min={3}
                    max={7}
                    value={createForm.boardSize}
                    onChange={(event) =>
                      setCreateForm((current) => ({
                        ...current,
                        boardSize: Number(event.target.value),
                      }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="max-players">Max players</label>
                  <input
                    id="max-players"
                    type="number"
                    min={2}
                    max={4}
                    value={createForm.maxPlayers}
                    onChange={(event) =>
                      setCreateForm((current) => ({
                        ...current,
                        maxPlayers: Number(event.target.value),
                      }))
                    }
                  />
                </div>

                <label className="pill">
                  <input
                    type="checkbox"
                    checked={createForm.vsBot}
                    onChange={(event) =>
                      setCreateForm((current) => ({
                        ...current,
                        vsBot: event.target.checked,
                      }))
                    }
                  />
                  Enable bot opponent
                </label>

                <button className="btn btn-primary" onClick={handleCreateSession}>
                  Create session
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-body stack">
                <h2 className="section-title">Find by code</h2>
                <div className="field">
                  <label htmlFor="join-code">Join code</label>
                  <input
                    id="join-code"
                    value={joinCode}
                    onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                  />
                </div>

                <button
                  className="btn btn-secondary"
                  disabled={joinCode.length < 6}
                  onClick={() => handleJoinSession(joinCode)}
                >
                  Join session
                </button>
                <div className="status">{statusMessage}</div>
              </div>
            </section>
          </aside>

          <section className="stack">
            <section className="panel">
              <div className="panel-body stack">
                <div className="split">
                  <h2 className="section-title">Open sessions</h2>
                  <span className="muted">
                    {(lobbyQuery.data ?? []).length} available
                  </span>
                </div>
                <div className="session-list">
                  {(lobbyQuery.data ?? []).map((item) => (
                    <div className="card stack" key={item.sessionId}>
                      <div className="split">
                        <strong>{item.code}</strong>
                        <span className="muted">
                          {item.playerCount}/{item.maxPlayers}
                        </span>
                      </div>
                      <div className="muted">
                        {item.boardSize}x{item.boardSize} • {item.status}
                      </div>
                      <div className="row">
                        <button
                          className="btn btn-secondary"
                          onClick={() => handleJoinSession(item.code)}
                        >
                          Join
                        </button>
                        <Link className="btn btn-secondary" href={`/game/${item.sessionId}`}>
                          Open room
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="dashboard-grid inner-grid">
              <section className="panel">
                <div className="panel-body stack">
                  <h2 className="section-title">History</h2>
                  <div className="history-list">
                    {(historyQuery.data ?? []).map((match) => (
                      <div className="card stack" key={match.sessionId}>
                        <div className="split">
                          <strong>{match.code}</strong>
                          <span className="muted">{match.finishedAt}</span>
                        </div>
                        <div>
                          Winner: {match.winnerName ?? "n/a"} • {match.boardSize}x
                          {match.boardSize}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-body stack">
                  <h2 className="section-title">Ratings</h2>
                  <div className="history-list">
                    {(ratingsQuery.data ?? []).map((rating) => (
                      <div className="card split" key={rating.userId}>
                        <div>
                          <strong>{rating.name}</strong>
                          <div className="muted">
                            wins {rating.wins} • losses {rating.losses}
                          </div>
                        </div>
                        <strong>{rating.rating}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </section>
          </section>
        </div>
    </main>
  );
}
