# Agent Rules

- Keep backend code in `src/server`, database code in `src/db`, frontend code in `app` and `src/components`.
- Use TypeScript `strict` mode and avoid `any`.
- Realtime transport is `WebSocket`; CRUD and query operations go through `tRPC`.
- Authentication is handled by `Better Auth`; do not add parallel auth mechanisms.
- Database is file-based SQLite via `Drizzle` and `better-sqlite3`.
- If code changes affect behavior, update documentation in `docs/`.
- Prefer extending the current domain model instead of duplicating game state logic in the frontend.
