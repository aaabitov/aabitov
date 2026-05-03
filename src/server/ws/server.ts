import type { Server as HttpServer } from "node:http";
import { parse } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth";
import { gameSessionService } from "../services/game-session-service";

type ClientBinding = {
  ws: WebSocket;
  sessionId: string;
};

export function createRealtimeServer(server: HttpServer) {
  const websocketServer = new WebSocketServer({ noServer: true });
  const clients = new Set<ClientBinding>();

  gameSessionService.subscribe((sessionId, event) => {
    const serialized = JSON.stringify(event);

    for (const client of clients) {
      if (client.sessionId === sessionId && client.ws.readyState === client.ws.OPEN) {
        client.ws.send(serialized);
      }
    }
  });

  server.on("upgrade", async (request, socket, head) => {
    const { pathname, query } = parse(request.url ?? "", true);
    if (pathname !== "/ws") {
      socket.destroy();
      return;
    }

    const authSession = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (!authSession?.user) {
      socket.destroy();
      return;
    }

    const sessionId = typeof query.sessionId === "string" ? query.sessionId : "";
    if (!sessionId) {
      socket.destroy();
      return;
    }

    websocketServer.handleUpgrade(request, socket, head, (ws) => {
      clients.add({
        ws,
        sessionId,
      });

      ws.on("message", async (raw) => {
        const payload = JSON.parse(raw.toString()) as
          | { type: "submit-attempt"; sessionId: string; selectedNumber: number };

        if (payload.type !== "submit-attempt") {
          return;
        }

        try {
          await gameSessionService.submitAttempt(
            payload.sessionId,
            authSession.user.id,
            payload.selectedNumber,
          );
        } catch (error) {
          ws.send(
            JSON.stringify({
              type: "error",
              message: error instanceof Error ? error.message : "Attempt failed.",
            }),
          );
        }
      });

      ws.on("close", () => {
        for (const client of clients) {
          if (client.ws === ws) {
            clients.delete(client);
          }
        }
      });

      void gameSessionService
        .getSessionState(sessionId, authSession.user.id)
        .then((state) => {
          ws.send(
            JSON.stringify({
              type: "session-state",
              state,
            }),
          );
        })
        .catch((error) => {
          ws.send(
            JSON.stringify({
              type: "error",
              message: error instanceof Error ? error.message : "Unable to load session.",
            }),
          );
        });
    });
  });

  return websocketServer;
}
