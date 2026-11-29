import "dotenv/config";
import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/server/db";
import { PrismaChatStateStore } from "../src/server/prismaState";

const TEST_DB_URL = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = TEST_DB_URL ? describe : describe.skip;

describeWithDb("PrismaChatStateStore (DATABASE_URL_TEST)", () => {
  let prisma: PrismaClient;
  let store: PrismaChatStateStore;
  const createdRoomSlugs: string[] = [];

  beforeAll(() => {
    prisma = createPrismaClient(TEST_DB_URL!);
    store = new PrismaChatStateStore(prisma);
  });

  afterEach(async () => {
    if (createdRoomSlugs.length > 0) {
      await prisma.room.deleteMany({
        where: { slug: { in: createdRoomSlugs.splice(0) } },
      });
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it(
    "persists rooms and messages and paginates history with cursors",
    async () => {
      const slug = `test-room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      createdRoomSlugs.push(slug);

      const created = await store.createRoom({
        id: slug,
        name: slug,
        description: "Integration test room",
      });
      expect(created.id).toBe(slug);
      expect(await store.hasRoom(slug)).toBe(true);

      const roomRow = await prisma.room.findUniqueOrThrow({
        where: { slug },
        select: { id: true },
      });

      // Bulk-insert 54 messages + 1 via store.pushMessage (55 total) for fast remote Neon tests
      const baseTime = Date.now() - 100_000;
      await prisma.message.createMany({
        data: Array.from({ length: 54 }, (_, idx) => {
          const i = idx + 1;
          return {
            roomId: roomRow.id,
            senderName: "Tester",
            senderAvatarColor: "#6366f1",
            content: `persisted-${i}`,
            type: "message",
            createdAt: new Date(baseTime + i * 1000),
          };
        }),
      });

      const saved = await store.pushMessage(slug, {
        id: "temp-55",
        type: "message",
        sender: "Tester",
        avatarColor: "#6366f1",
        content: "persisted-55",
        roomId: slug,
        timestamp: new Date(baseTime + 55 * 1000).toISOString(),
      });
      expect(saved.content).toBe("persisted-55");

      const firstPage = await store.getRoomHistory(slug, { limit: 50 });
      expect(firstPage.messages).toHaveLength(50);
      expect(firstPage.messages[0].content).toBe("persisted-6");
      expect(firstPage.messages[49].content).toBe("persisted-55");
      expect(firstPage.hasMore).toBe(true);
      expect(firstPage.nextCursor).toBe(firstPage.messages[0].id);

      const secondPage = await store.getRoomHistory(slug, {
        limit: 50,
        beforeId: firstPage.nextCursor!,
      });
      expect(secondPage.messages).toHaveLength(5);
      expect(secondPage.messages[0].content).toBe("persisted-1");
      expect(secondPage.messages[4].content).toBe("persisted-5");
      expect(secondPage.hasMore).toBe(false);
      expect(secondPage.nextCursor).toBeNull();
    },
    30_000
  );
});
