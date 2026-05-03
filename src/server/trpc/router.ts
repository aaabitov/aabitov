import { z } from "zod";
import { gameSessionService } from "../services/game-session-service";
import { protectedProcedure, router } from "./trpc";

export const appRouter = router({
  viewer: router({
    session: protectedProcedure.query(({ ctx }) => ctx.session),
  }),
  lobby: router({
    listOpenSessions: protectedProcedure.query(() => gameSessionService.listOpenSessions()),
    listHistory: protectedProcedure.query(() => gameSessionService.listHistory()),
    listRatings: protectedProcedure.query(() => gameSessionService.listRatings()),
    createSession: protectedProcedure
      .input(
        z.object({
          boardSize: z.number().int().min(3).max(7),
          maxPlayers: z.number().int().min(2).max(4),
          vsBot: z.boolean(),
        }),
      )
      .mutation(({ ctx, input }) =>
        gameSessionService.createSession(
          {
            id: ctx.session.user.id,
            name: ctx.session.user.name,
            email: ctx.session.user.email,
          },
          input,
        ),
      ),
    joinSession: protectedProcedure
      .input(
        z.object({
          code: z.string().min(6).max(6),
        }),
      )
      .mutation(({ ctx, input }) =>
        gameSessionService.joinSession(
          {
            id: ctx.session.user.id,
            name: ctx.session.user.name,
            email: ctx.session.user.email,
          },
          input.code.toUpperCase(),
        ),
      ),
    startSession: protectedProcedure
      .input(
        z.object({
          sessionId: z.string().min(1),
        }),
      )
      .mutation(({ ctx, input }) =>
        gameSessionService.startSession(ctx.session.user.id, input.sessionId),
      ),
    getSessionState: protectedProcedure
      .input(
        z.object({
          sessionId: z.string().min(1),
        }),
      )
      .mutation(({ ctx, input }) =>
        gameSessionService.getSessionState(input.sessionId, ctx.session.user.id),
      ),
  }),
});

export type AppRouter = typeof appRouter;
