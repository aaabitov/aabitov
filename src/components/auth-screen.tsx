"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AuthScreen() {
  const router = useRouter();
  const { data: session, isPending, refetch } = authClient.useSession();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [form, setForm] = useState({
    name: "Player One",
    email: "player@example.com",
    password: "password123",
  });
  const [statusMessage, setStatusMessage] = useState("");

  async function handleSubmit() {
    setStatusMessage("");

    const result =
      mode === "sign-up"
        ? await authClient.signUp.email({
            email: form.email,
            password: form.password,
            name: form.name,
          })
        : await authClient.signIn.email({
            email: form.email,
            password: form.password,
          });

    if (result.error) {
      setStatusMessage(result.error.message ?? "Authentication failed.");
      return;
    }

    await refetch();
    router.push("/lobby");
  }

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="eyebrow">Access</div>
        <h1>Enter the Schulte arena.</h1>
        <p>
          Sign in to create sessions, join competitive boards, and keep your rating
          history.
        </p>
      </section>

      <section className="auth-layout">
        <div className="panel">
          <div className="panel-body stack">
            <h2 className="section-title">Authentication</h2>

            {session?.user ? (
              <div className="stack">
                <div className="pill">{session.user.name}</div>
                <div className="muted">{session.user.email}</div>
                <button
                  className="btn btn-primary"
                  onClick={() => router.push("/lobby")}
                >
                  Continue to lobby
                </button>
              </div>
            ) : (
              <>
                <div className="auth-tabs">
                  <button
                    className={mode === "sign-in" ? "active" : ""}
                    onClick={() => setMode("sign-in")}
                  >
                    Sign in
                  </button>
                  <button
                    className={mode === "sign-up" ? "active" : ""}
                    onClick={() => setMode("sign-up")}
                  >
                    Sign up
                  </button>
                </div>

                <div className="field">
                  <label htmlFor="name">Display name</label>
                  <input
                    id="name"
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, name: event.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="email">Email</label>
                  <input
                    id="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, email: event.target.value }))
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="password">Password</label>
                  <input
                    id="password"
                    type="password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, password: event.target.value }))
                    }
                  />
                </div>

                <button
                  className="btn btn-primary"
                  disabled={isPending}
                  onClick={handleSubmit}
                >
                  {mode === "sign-up" ? "Create account" : "Enter arena"}
                </button>
              </>
            )}

            <div className="status">{statusMessage}</div>
          </div>
        </div>
      </section>
    </main>
  );
}
