import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import { bootstrapDatabase } from "../db/bootstrap";
import { auth } from "./auth";
import { createTrpcContext } from "./trpc/context";
import { appRouter } from "./trpc/router";
import { createRealtimeServer } from "./ws/server";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";

bootstrapDatabase();

app.use(
  cors({
    origin: frontendOrigin,
    credentials: true,
  }),
);

app.all("/api/auth/*", toNodeHandler(auth));

app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use(
  "/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext: createTrpcContext,
  }),
);

const server = app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});

createRealtimeServer(server);
