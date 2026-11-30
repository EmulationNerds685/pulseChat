import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrismaClient } from "@/server/db";
import { formatZodError, updateProfileSchema } from "@/types/schemas";

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const prisma = getPrismaClient();
  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data: {
      name: parsed.data.name,
      avatarColor: parsed.data.avatarColor,
      ...(parsed.data.avatarMode !== undefined
        ? { avatarMode: parsed.data.avatarMode }
        : {}),
      ...(parsed.data.readReceipts !== undefined
        ? { readReceipts: parsed.data.readReceipts }
        : {}),
    },
    select: {
      id: true,
      name: true,
      avatarColor: true,
      avatarMode: true,
      readReceipts: true,
      lastRoomId: true,
    },
  });

  return NextResponse.json({ ok: true, user: updated });
}
