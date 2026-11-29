import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_ROOMS } from "../src/server/state";

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DIRECT_URL or DATABASE_URL must be set to seed the database."
    );
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    for (const room of DEFAULT_ROOMS) {
      await prisma.room.upsert({
        where: { slug: room.id },
        update: {
          name: room.name,
          description: room.description,
        },
        create: {
          slug: room.id,
          name: room.name,
          description: room.description,
          isPrivate: false,
        },
      });
    }
    console.log(`Seeded ${DEFAULT_ROOMS.length} default rooms.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
