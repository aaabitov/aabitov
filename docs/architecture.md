# Architecture

## Modules

- `app/`: Next.js application shell.
- `src/components/`: client UI for auth, lobby, and the live match.
- `src/db/`: SQLite connection, schema, and bootstrap.
- `src/server/`: Express API, Better Auth, tRPC router, WebSocket server, game services.
- `tests/`: server-domain tests.

## Runtime design

- `Express` listens on `3001`.
- `Next.js` listens on `3000`.
- `Better Auth` is mounted on `/api/auth/*`.
- `tRPC` is mounted on `/trpc`.
- `WebSocket` upgrades on `/ws`.

## Persistence

- File DB path is taken from `DATABASE_FILE`, default `./data/app.db`.
- Match metadata, players, attempts, and ratings are persisted in SQLite.
- Active in-progress session state is mirrored in memory to simplify realtime fan-out and conflict resolution.

## Library choices

- `ws` over Socket.IO: lower protocol overhead, no custom client protocol layer, enough for typed app events.
- `tRPC` over REST for CRUD: less schema duplication and better end-to-end typing in a TypeScript-only stack.
- `Drizzle` over Prisma: lighter runtime, SQL-first, and works cleanly with SQLite for this project.
- `better-sqlite3` over `sqlite3`: synchronous and stable for a small single-node game server; simpler with Drizzle.
- `Vitest` over Jest: faster startup and better TS ergonomics for pure server logic tests.

## Game rules

- The board is generated on the server and is identical for all players.
- Every player keeps an independent `nextTarget`.
- A correct click always advances that player's target even if another player already claimed the same number first.
- Cell color is assigned only to the first player who correctly clicked that number.
- Invalid attempts are recorded and increase the player's error count.
