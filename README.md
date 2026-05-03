# Shared Schulte Tables

Full-stack multiplayer Schulte tables trainer on `Next.js + Express + WebSocket + tRPC + Drizzle + Better Auth + SQLite`.

## Run

```bash
make install
make dev
```

Or with Docker:

```bash
docker compose up --build
```

Frontend: `http://localhost:3000`  
Backend: `http://localhost:3001`

## Stack decisions

- `WebSocket` for realtime game state because the game needs low-latency fan-out events and deterministic shared state updates.
- `tRPC` for CRUD because client-server types stay aligned without OpenAPI boilerplate.
- `Drizzle + better-sqlite3` for a small file-based SQLite deployment with typed SQL access.
- `Better Auth` for cookie sessions and email/password auth without hand-rolled auth flows.
- `Vitest` for fast server-domain tests.

Details are in [docs/architecture.md](docs/architecture.md).
