import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import type { SocketAuthenticator } from "../../src/server/auth";
import {
  attachChatSocketServer,
  type AttachChatSocketServerOptions,
} from "../../src/server/socket";
import type { ChatStateStore } from "../../src/server/state";
import type {
  AuthenticatedUser,
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/types/chat";

export type TestClientSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

export interface TestChatServer {
  httpServer: HttpServer;
  store: ChatStateStore;
  url: string;
  connectClient: (
    user?: Partial<AuthenticatedUser>
  ) => Promise<TestClientSocket>;
  connectRaw: (options?: {
    extraHeaders?: Record<string, string>;
  }) => TestClientSocket;
  close: () => Promise<void>;
}

const defaultTestAuthenticator: SocketAuthenticator = async (socket) => {
  const raw = socket.handshake.headers["x-test-user"];
  if (typeof raw !== "string" || !raw) return null;
  try {
    return JSON.parse(raw) as AuthenticatedUser;
  } catch {
    return null;
  }
};

export async function startTestChatServer(
  options: AttachChatSocketServerOptions = {}
): Promise<TestChatServer> {
  const httpServer = createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });

  const { io, store } = attachChatSocketServer(httpServer, {
    authenticateSocket: defaultTestAuthenticator,
    ...options,
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(0, "127.0.0.1", () => resolve());
  });

  const { port } = httpServer.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;
  const clients: TestClientSocket[] = [];
  let userCounter = 0;

  const connectRaw = (opts?: { extraHeaders?: Record<string, string> }) => {
    const client: TestClientSocket = createClient(url, {
      path: "/api/socketio",
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: opts?.extraHeaders,
    });
    clients.push(client);
    return client;
  };

  const connectClient = (user?: Partial<AuthenticatedUser>) =>
    new Promise<TestClientSocket>((resolve, reject) => {
      userCounter += 1;
      const authUser: AuthenticatedUser = {
        id: user?.id ?? `user-${userCounter}`,
        username: user?.username ?? `User${userCounter}`,
        avatarColor: user?.avatarColor ?? "#6366f1",
        avatarMode: user?.avatarMode,
        readReceipts: user?.readReceipts,
        email: user?.email ?? null,
        image: user?.image ?? null,
        lastRoomId: user?.lastRoomId ?? null,
      };
      const client = connectRaw({
        extraHeaders: { "x-test-user": JSON.stringify(authUser) },
      });
      client.once("connect", () => resolve(client));
      client.once("connect_error", (err) => reject(err));
    });

  const close = async () => {
    for (const c of clients) {
      if (c.connected) c.disconnect();
      c.close();
    }
    await new Promise<void>((resolve) => {
      io.close(() => {
        if (httpServer.listening) {
          httpServer.close(() => resolve());
        } else {
          resolve();
        }
      });
    });
  };

  return { httpServer, store, url, connectClient, connectRaw, close };
}

export function waitForEvent<T = unknown>(
  socket: TestClientSocket,
  event: keyof ServerToClientEvents,
  timeoutMs = 2000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const rawSocket = socket as unknown as Socket;
    const timer = setTimeout(() => {
      rawSocket.off(event, handler);
      reject(new Error(`Timed out waiting for event "${event}"`));
    }, timeoutMs);

    const handler = (data: T) => {
      clearTimeout(timer);
      resolve(data);
    };

    rawSocket.once(event, handler);
  });
}
