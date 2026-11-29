import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";

export interface RedisConnections {
  client: Redis;
  pubClient: Redis;
  subClient: Redis;
  adapter: ReturnType<typeof createAdapter>;
  ping: () => Promise<boolean>;
  disconnect: () => Promise<void>;
}

export function createRedisConnections(redisUrl: string): RedisConnections {
  const baseOptions = {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  };

  const client = new Redis(redisUrl, baseOptions);
  const pubClient = new Redis(redisUrl, baseOptions);
  const subClient = pubClient.duplicate();

  client.on("error", (err) => {
    console.error("> Redis client error:", err.message);
  });
  pubClient.on("error", (err) => {
    console.error("> Redis pubClient error:", err.message);
  });
  subClient.on("error", (err) => {
    console.error("> Redis subClient error:", err.message);
  });

  const adapter = createAdapter(pubClient, subClient);

  const ping = async (): Promise<boolean> => {
    const res = await client.ping();
    return res === "PONG";
  };

  const disconnect = async (): Promise<void> => {
    await Promise.allSettled([
      client.quit(),
      pubClient.quit(),
      subClient.quit(),
    ]);
  };

  return { client, pubClient, subClient, adapter, ping, disconnect };
}
