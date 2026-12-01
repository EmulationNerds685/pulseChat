import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { startAttachmentCleanupTimer } from "./attachmentCleanup";
import {
  createPrismaSocketAuthenticator,
  type SocketAuthenticator,
} from "./auth";
import { buildCspDirectives } from "./csp";
import { disconnectPrisma, getPrismaClient } from "./db";
import {
  InMemoryPresenceStore,
  RedisPresenceStore,
  type ChatPresenceStore,
} from "./presence";
import { PrismaChatStateStore } from "./prismaState";
import { getStorageProviderFromEnv } from "./storage";
import {
  InMemoryChatRateLimiter,
  RedisChatRateLimiter,
  type ChatRateLimiter,
} from "./rateLimiter";
import { checkReadiness } from "./readiness";
import { createRedisConnections, type RedisConnections } from "./redis";
import { attachChatSocketServer } from "./socket";
import { InMemoryChatStateStore, type ChatStateStore } from "./state";

const dev =
  process.env.NODE_ENV !== "production" && !process.argv.includes("--prod");
const hostname = process.env.HOSTNAME || (dev ? "localhost" : "0.0.0.0");
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

function createBackendServices(): {
  store: ChatStateStore;
  authenticateSocket: SocketAuthenticator;
  rateLimiter: ChatRateLimiter;
  redis: RedisConnections | null;
  checkDb?: () => Promise<boolean>;
} {
  let redis: RedisConnections | null = null;
  let presence: ChatPresenceStore = new InMemoryPresenceStore();
  let rateLimiter: ChatRateLimiter = new InMemoryChatRateLimiter();

  if (process.env.REDIS_URL) {
    console.log(
      "> Using Redis (@socket.io/redis-adapter, RedisPresenceStore, RedisChatRateLimiter)"
    );
    redis = createRedisConnections(process.env.REDIS_URL);
    presence = new RedisPresenceStore(redis.client);
    rateLimiter = new RedisChatRateLimiter(redis.client);
  } else {
    console.log(
      "> REDIS_URL is not set; using in-memory presence, typing, and rate limiting."
    );
  }

  if (process.env.DATABASE_URL) {
    console.log("> Using PrismaChatStateStore (PostgreSQL) + Auth.js sessions");
    const prisma = getPrismaClient();
    return {
      store: new PrismaChatStateStore(prisma, presence),
      authenticateSocket: createPrismaSocketAuthenticator(prisma),
      rateLimiter,
      redis,
      checkDb: async () => {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      },
    };
  }

  console.warn(
    "> DATABASE_URL is not set; falling back to InMemoryChatStateStore (socket auth will fail closed)."
  );
  return {
    store: new InMemoryChatStateStore(presence),
    authenticateSocket: async () => null,
    rateLimiter,
    redis,
  };
}

app.prepare().then(() => {
  let isShuttingDown = false;

  const { store, authenticateSocket, rateLimiter, redis, checkDb } =
    createBackendServices();
  const storageProvider = getStorageProviderFromEnv();
  if (storageProvider) {
    console.log(`> Image uploads enabled (provider: ${storageProvider.name}).`);
  }
  const stopAttachmentCleanup = storageProvider
    ? startAttachmentCleanupTimer({
        store,
        storage: storageProvider,
        redis: redis?.client,
      })
    : null;

  const { cspHeader } = buildCspDirectives(process.env);

  const httpServer = createServer((req, res) => {
    res.setHeader("Content-Security-Policy", cspHeader);
    const pathname = req.url?.split("?")[0];

    if (req.method === "GET" && pathname === "/healthz") {
      if (isShuttingDown) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "shutting_down" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    if (req.method === "GET" && pathname === "/readyz") {
      if (isShuttingDown) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "shutting_down" }));
        return;
      }

      void checkReadiness({
        checkDb,
        checkRedis: redis ? redis.ping : undefined,
      }).then((result) => {
        res.writeHead(result.ok ? 200 : 503, {
          "Content-Type": "application/json",
        });
        res.end(JSON.stringify(result));
      });
      return;
    }

    return handler(req, res);
  });

  const { io } = attachChatSocketServer(httpServer, {
    store,
    storageProvider,
    authenticateSocket,
    rateLimiter,
    adapter: redis?.adapter,
  });

  const finalizeShutdown = (
    forceExitTimer: ReturnType<typeof setTimeout>,
    exitCode: number
  ) => {
    void Promise.allSettled([
      disconnectPrisma(),
      redis ? redis.disconnect() : Promise.resolve(),
    ]).finally(() => {
      clearTimeout(forceExitTimer);
      console.log("> Shutdown complete.");
      process.exit(exitCode);
    });
  };

  const shutdown = (signal: NodeJS.Signals) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    stopAttachmentCleanup?.();
    console.log(`\n> Received ${signal}. Shutting down gracefully...`);

    const forceExitTimer = setTimeout(() => {
      console.error("> Graceful shutdown timed out after 10s. Forcing exit.");
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    io.close((err?: Error & { code?: string }) => {
      if (err && err.code !== "ERR_SERVER_NOT_RUNNING") {
        console.error("> Error during Socket.IO shutdown:", err);
        finalizeShutdown(forceExitTimer, 1);
        return;
      }

      if (httpServer.listening) {
        httpServer.close((httpErr) => {
          if (httpErr) {
            console.error("> Error closing HTTP server:", httpErr);
            finalizeShutdown(forceExitTimer, 1);
            return;
          }
          finalizeShutdown(forceExitTimer, 0);
        });
      } else {
        finalizeShutdown(forceExitTimer, 0);
      }
    });

    httpServer.closeIdleConnections?.();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(
        `> Next.js Real-Time Chat ready on http://${hostname}:${port}`
      );
    });
});
