import type { PrismaClient } from "@prisma/client";
import type {
  AvatarMode,
  ChatMessage,
  DmSummary,
  DmUserSummary,
  OnlineUser,
  ReactionSummary,
  RoomCounts,
  RoomMemberSummary,
  RoomReadState,
  RoomSummary,
  RoomUnreadCount,
  TypingUser,
  UserRecord,
} from "../types/chat";
import { MAX_DISTINCT_REACTIONS_PER_MESSAGE } from "../types/constants";
import { InMemoryPresenceStore, type ChatPresenceStore } from "./presence";
import {
  buildDmKey,
  buildDmSlug,
  buildReplyPreview,
  escapeLikePattern,
  HISTORY_PAGE_SIZE,
  type ChatStateStore,
  type EditMessageResult,
  type MarkReadResult,
  type MessageLookupRecord,
  type RoomHistoryPage,
  type SoftDeleteMessageResult,
  type StartDmResult,
  type StoredAttachmentRecord,
  type ToggleReactionResult,
  type ValidateAttachmentsResult,
} from "./state";

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export class PrismaChatStateStore implements ChatStateStore {
  private readonly prisma: PrismaClient;
  private readonly presence: ChatPresenceStore;

  constructor(
    prisma: PrismaClient,
    presence: ChatPresenceStore = new InMemoryPresenceStore()
  ) {
    this.prisma = prisma;
    this.presence = presence;
  }

  async hasRoom(roomId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    return room !== null;
  }

  async getRoomMeta(
    roomId: string
  ): Promise<Omit<RoomSummary, "userCount"> | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: {
        slug: true,
        name: true,
        description: true,
        isPrivate: true,
        isDirect: true,
        ownerId: true,
      },
    });
    if (!room) return null;
    return {
      id: room.slug,
      name: room.name,
      description: room.description,
      isPrivate: room.isPrivate,
      isDirect: room.isDirect,
      ownerId: room.ownerId,
    };
  }

  async createRoom(room: {
    id: string;
    name: string;
    description: string;
    isPrivate?: boolean;
    ownerId?: string | null;
  }): Promise<RoomSummary> {
    const isPrivate = Boolean(room.isPrivate);
    const ownerId = room.ownerId ?? null;
    const created = await this.prisma.room.create({
      data: {
        slug: room.id,
        name: room.name,
        description: room.description,
        isPrivate,
        ownerId,
        ...(ownerId
          ? {
            memberships: {
              create: {
                userId: ownerId,
                role: "owner",
              },
            },
          }
          : {}),
      },
    });
    return {
      id: created.slug,
      name: created.name,
      description: created.description,
      isPrivate: created.isPrivate,
      ownerId: created.ownerId,
      userCount: 0,
    };
  }

  async updateRoom(
    roomId: string,
    updates: { name?: string; description?: string; isPrivate?: boolean }
  ): Promise<RoomSummary | null> {
    const existing = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!existing) return null;

    const updated = await this.prisma.room.update({
      where: { id: existing.id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined
          ? { description: updates.description }
          : {}),
        ...(updates.isPrivate !== undefined
          ? { isPrivate: updates.isPrivate }
          : {}),
      },
    });

    return {
      id: updated.slug,
      name: updated.name,
      description: updated.description,
      isPrivate: updated.isPrivate,
      ownerId: updated.ownerId,
      userCount: await this.presence.getRoomUserCount(updated.slug),
    };
  }

  async deleteRoom(roomId: string): Promise<boolean> {
    const result = await this.prisma.room.deleteMany({
      where: { slug: roomId },
    });
    await this.presence.clearRoomTyping(roomId);
    return result.count > 0;
  }

  async addMember(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isDirect: true },
    });
    if (!room || room.isDirect) return;

    await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: { role },
      create: { userId, roomId: room.id, role },
    });
  }

  async ensureMembership(
    roomId: string,
    userId: string,
    role = "member"
  ): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isDirect: true },
    });
    if (!room || room.isDirect) return;

    await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: {},
      create: { userId, roomId: room.id, role, lastReadAt: new Date() },
    });
  }

  async canAccessRoom(roomId: string, userId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isPrivate: true, isDirect: true, ownerId: true },
    });
    if (!room) return false;
    if (room.isDirect) {
      const membership = await this.prisma.membership.findUnique({
        where: { userId_roomId: { userId, roomId: room.id } },
        select: { id: true },
      });
      return membership !== null;
    }
    if (!room.isPrivate) return true;
    if (room.ownerId === userId) return true;

    const membership = await this.prisma.membership.findUnique({
      where: { userId_roomId: { userId, roomId: room.id } },
      select: { id: true },
    });
    return membership !== null;
  }

  async getRoomMemberUserIds(roomId: string): Promise<string[]> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return [];

    const rows = await this.prisma.membership.findMany({
      where: { roomId: room.id },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  async searchRoomMembers(
    roomId: string,
    query: string,
    limit: number
  ): Promise<RoomMemberSummary[]> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isPrivate: true },
    });
    if (!room) return [];

    const prefix = query.trim();

    if (room.isPrivate) {
      const memberships = await this.prisma.membership.findMany({
        where: {
          roomId: room.id,
          ...(prefix
            ? {
              user: {
                name: { startsWith: prefix, mode: "insensitive" },
              },
            }
            : {}),
        },
        take: limit,
        select: {
          user: {
            select: {
              id: true,
              name: true,
              avatarColor: true,
              image: true,
              avatarMode: true,
            },
          },
        },
      });

      return memberships.map((m) => ({
        userId: m.user.id,
        username: m.user.name?.trim() || "User",
        avatarColor: m.user.avatarColor || "#6366f1",
        avatarImage: m.user.image ?? null,
        avatarMode: m.user.avatarMode ?? "PHOTO",
      }));
    }

    const users = await this.prisma.user.findMany({
      where: prefix
        ? {
          name: { startsWith: prefix, mode: "insensitive" },
        }
        : undefined,
      take: limit,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        avatarColor: true,
        image: true,
        avatarMode: true,
      },
    });

    return users.map((u) => ({
      userId: u.id,
      username: u.name?.trim() || "User",
      avatarColor: u.avatarColor || "#6366f1",
      avatarImage: u.image ?? null,
      avatarMode: u.avatarMode ?? "PHOTO",
    }));
  }

  getUsersInRoom(roomId: string): Promise<OnlineUser[]> {
    return this.presence.getUsersInRoom(roomId);
  }

  async getRoomsForUser(userId: string): Promise<RoomSummary[]> {
    const rooms = await this.prisma.room.findMany({
      where: {
        isDirect: false,
        OR: [
          { isPrivate: false },
          { ownerId: userId },
          { memberships: { some: { userId } } },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        slug: true,
        name: true,
        description: true,
        isPrivate: true,
        ownerId: true,
      },
    });

    return Promise.all(
      rooms.map(async (room) => ({
        id: room.slug,
        name: room.name,
        description: room.description,
        isPrivate: room.isPrivate,
        isDirect: false,
        ownerId: room.ownerId,
        userCount: await this.presence.getRoomUserCount(room.slug),
      }))
    );
  }

  async getPublicRoomCounts(): Promise<RoomCounts> {
    const rooms = await this.prisma.room.findMany({
      where: { isPrivate: false, isDirect: false },
      select: { slug: true },
    });

    const entries = await Promise.all(
      rooms.map(
        async (room) =>
          [room.slug, await this.presence.getRoomUserCount(room.slug)] as const
      )
    );

    return Object.fromEntries(entries);
  }

  async pushMessage(roomId: string, msg: ChatMessage): Promise<ChatMessage> {
    const { message } = await this.pushMessageWithIdempotency(roomId, msg);
    return message;
  }

  async pushMessageWithIdempotency(
    roomId: string,
    msg: ChatMessage
  ): Promise<{ message: ChatMessage; created: boolean }> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return { message: msg, created: false };

    const mentionIds = msg.mentionedUserIds ?? [];

    try {
      const saved = await this.prisma.message.create({
        data: {
          roomId: room.id,
          userId: msg.userId ?? null,
          clientId: msg.clientId ?? null,
          replyToId: msg.replyToId ?? null,
          senderName: msg.sender,
          senderAvatarColor: msg.avatarColor ?? null,
          content: msg.content,
          type: msg.type,
          createdAt: new Date(msg.timestamp),
          ...(mentionIds.length > 0
            ? {
              mentions: {
                createMany: {
                  data: mentionIds.map((userId) => ({ userId })),
                  skipDuplicates: true,
                },
              },
            }
            : {}),
        },
        include: {
          mentions: { select: { userId: true } },
          replyTo: {
            select: {
              id: true,
              senderName: true,
              content: true,
              deletedAt: true,
            },
          },
        },
      });

      return {
        created: true,
        message: {
          id: saved.id,
          type: saved.type === "system" ? "system" : "message",
          sender: saved.senderName,
          senderId: msg.senderId,
          userId: saved.userId ?? undefined,
          clientId: saved.clientId ?? undefined,
          avatarColor: saved.senderAvatarColor ?? undefined,
          avatarImage: msg.avatarImage ?? null,
          avatarMode: msg.avatarMode ?? "PHOTO",
          mentionedUserIds: saved.mentions.map((m) => m.userId),
          content: saved.content,
          roomId,
          timestamp: saved.createdAt.toISOString(),
          editedAt: saved.editedAt?.toISOString() ?? null,
          deletedAt: saved.deletedAt?.toISOString() ?? null,
          replyToId: saved.replyToId ?? null,
          replyTo: saved.replyTo ? buildReplyPreview(saved.replyTo) : null,
          reactions: [],
        },
      };
    } catch (err) {
      if (isUniqueConstraintError(err) && msg.userId && msg.clientId) {
        const existing = await this.prisma.message.findUnique({
          where: {
            userId_clientId: {
              userId: msg.userId,
              clientId: msg.clientId,
            },
          },
          include: {
            mentions: { select: { userId: true } },
            user: { select: { image: true, avatarMode: true } },
            replyTo: {
              select: {
                id: true,
                senderName: true,
                content: true,
                deletedAt: true,
              },
            },
          },
        });
        if (existing) {
          const isDeleted = Boolean(existing.deletedAt);
          return {
            created: false,
            message: {
              id: existing.id,
              type: existing.type === "system" ? "system" : "message",
              sender: existing.senderName,
              senderId: msg.senderId,
              userId: existing.userId ?? undefined,
              clientId: existing.clientId ?? undefined,
              avatarColor: existing.senderAvatarColor ?? undefined,
              avatarImage: existing.user?.image ?? msg.avatarImage ?? null,
              avatarMode: existing.user?.avatarMode ?? msg.avatarMode ?? "PHOTO",
              mentionedUserIds: isDeleted
                ? []
                : existing.mentions.map((m) => m.userId),
              content: isDeleted ? "" : existing.content,
              roomId,
              timestamp: existing.createdAt.toISOString(),
              editedAt: existing.editedAt?.toISOString() ?? null,
              deletedAt: existing.deletedAt?.toISOString() ?? null,
              replyToId: existing.replyToId ?? null,
              replyTo: existing.replyTo
                ? buildReplyPreview(existing.replyTo)
                : null,
              reactions: [],
            },
          };
        }
      }
      throw err;
    }
  }

  async getMessageById(messageId: string): Promise<MessageLookupRecord | null> {
    const row = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        userId: true,
        senderName: true,
        content: true,
        type: true,
        deletedAt: true,
        room: { select: { slug: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      roomId: row.room.slug,
      userId: row.userId ?? undefined,
      senderName: row.senderName,
      content: row.deletedAt ? "" : row.content,
      type: row.type === "system" ? "system" : "message",
      deletedAt: row.deletedAt?.toISOString() ?? null,
    };
  }

  async editMessage(
    messageId: string,
    editorUserId: string,
    content: string,
    mentionedUserIds: string[]
  ): Promise<EditMessageResult> {
    const existing = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        userId: true,
        type: true,
        deletedAt: true,
        room: { select: { slug: true } },
      },
    });
    if (!existing) {
      return { ok: false, error: "Message not found." };
    }
    if (existing.type !== "message") {
      return { ok: false, error: "System messages cannot be edited." };
    }
    if (existing.deletedAt) {
      return { ok: false, error: "Deleted messages cannot be edited." };
    }
    if (!existing.userId || existing.userId !== editorUserId) {
      return {
        ok: false,
        error: "Forbidden: only the message author can edit this message.",
      };
    }

    const uniqueMentions = Array.from(new Set(mentionedUserIds));
    const editedAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.messageMention.deleteMany({ where: { messageId } });
      return tx.message.update({
        where: { id: messageId },
        data: {
          content,
          editedAt,
          ...(uniqueMentions.length > 0
            ? {
              mentions: {
                createMany: {
                  data: uniqueMentions.map((userId) => ({ userId })),
                  skipDuplicates: true,
                },
              },
            }
            : {}),
        },
        include: {
          mentions: { select: { userId: true } },
          user: { select: { image: true, avatarMode: true } },
          replyTo: {
            select: {
              id: true,
              senderName: true,
              content: true,
              deletedAt: true,
            },
          },
        },
      });
    });

    return {
      ok: true,
      roomId: existing.room.slug,
      message: {
        id: updated.id,
        type: "message",
        sender: updated.senderName,
        userId: updated.userId ?? undefined,
        clientId: updated.clientId ?? undefined,
        avatarColor: updated.senderAvatarColor ?? undefined,
        avatarImage: updated.user?.image ?? null,
        avatarMode: updated.user?.avatarMode ?? "PHOTO",
        mentionedUserIds: updated.mentions.map((m) => m.userId),
        content: updated.content,
        roomId: existing.room.slug,
        timestamp: updated.createdAt.toISOString(),
        editedAt: updated.editedAt?.toISOString() ?? editedAt.toISOString(),
        deletedAt: null,
        replyToId: updated.replyToId ?? null,
        replyTo: updated.replyTo ? buildReplyPreview(updated.replyTo) : null,
      },
    };
  }

  async softDeleteMessage(
    messageId: string,
    actorUserId: string
  ): Promise<SoftDeleteMessageResult> {
    const existing = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        userId: true,
        type: true,
        deletedAt: true,
        room: { select: { slug: true, ownerId: true } },
      },
    });
    if (!existing) {
      return { ok: false, error: "Message not found." };
    }
    if (existing.type !== "message") {
      return { ok: false, error: "System messages cannot be deleted." };
    }
    if (existing.deletedAt) {
      return { ok: false, error: "Message is already deleted." };
    }

    const isAuthor = Boolean(existing.userId && existing.userId === actorUserId);
    const isRoomOwner = Boolean(
      existing.room.ownerId && existing.room.ownerId === actorUserId
    );
    if (!isAuthor && !isRoomOwner) {
      return {
        ok: false,
        error:
          "Forbidden: only the author or room owner can delete this message.",
      };
    }

    const deletedAt = new Date();
    const deletedAttachmentKeys = await this.prisma.$transaction(async (tx) => {
      await tx.messageMention.deleteMany({ where: { messageId } });
      await tx.reaction.deleteMany({ where: { messageId } });
      const linkedAttachments = await tx.attachment.findMany({
        where: { messageId, status: { not: "DELETED" } },
        select: { id: true, key: true },
      });
      if (linkedAttachments.length > 0) {
        await tx.attachment.updateMany({
          where: { id: { in: linkedAttachments.map((a) => a.id) } },
          data: { status: "DELETED", messageId: null },
        });
      }
      await tx.message.update({
        where: { id: messageId },
        data: {
          deletedAt,
          content: "",
        },
      });
      return linkedAttachments.map((a) => a.key);
    });

    return {
      ok: true,
      roomId: existing.room.slug,
      deletedAt: deletedAt.toISOString(),
      deletedAttachmentKeys,
    };
  }

  async toggleReaction(
    messageId: string,
    userId: string,
    emoji: string
  ): Promise<ToggleReactionResult> {
    const existing = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        type: true,
        deletedAt: true,
        room: { select: { slug: true } },
      },
    });
    if (!existing) {
      return { ok: false, error: "Message not found." };
    }
    if (existing.type !== "message") {
      return { ok: false, error: "Cannot react to system messages." };
    }
    if (existing.deletedAt) {
      return { ok: false, error: "Cannot react to a deleted message." };
    }

    const existingReaction = await this.prisma.reaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId,
          emoji,
        },
      },
      select: { id: true },
    });

    let reacted: boolean;
    if (existingReaction) {
      await this.prisma.reaction.delete({ where: { id: existingReaction.id } });
      reacted = false;
    } else {
      const distinct = await this.prisma.reaction.groupBy({
        by: ["emoji"],
        where: { messageId },
      });
      const alreadyHasEmoji = distinct.some((d) => d.emoji === emoji);
      if (
        !alreadyHasEmoji &&
        distinct.length >= MAX_DISTINCT_REACTIONS_PER_MESSAGE
      ) {
        return {
          ok: false,
          error: `At most ${MAX_DISTINCT_REACTIONS_PER_MESSAGE} distinct reactions are allowed per message.`,
        };
      }

      try {
        await this.prisma.reaction.create({
          data: { messageId, userId, emoji },
        });
      } catch (err) {
        if (!isUniqueConstraintError(err)) throw err;
      }
      reacted = true;
    }

    const [count, sampleRows] = await Promise.all([
      this.prisma.reaction.count({ where: { messageId, emoji } }),
      this.prisma.reaction.findMany({
        where: { messageId, emoji },
        orderBy: { createdAt: "asc" },
        take: 5,
        select: { userId: true },
      }),
    ]);

    return {
      ok: true,
      roomId: existing.room.slug,
      emoji,
      count,
      reacted,
      userIds: sampleRows.map((r) => r.userId),
    };
  }

  async getRoomHistory(
    roomId: string,
    options: {
      limit?: number;
      beforeId?: string;
      viewerUserId?: string;
      resolveAttachmentUrl?: (key: string) => string;
    } = {}
  ): Promise<RoomHistoryPage> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) {
      return { messages: [], hasMore: false, nextCursor: null };
    }

    const limit = Math.min(
      Math.max(1, options.limit ?? HISTORY_PAGE_SIZE),
      HISTORY_PAGE_SIZE
    );

    const rows = await this.prisma.message.findMany({
      where: { roomId: room.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(options.beforeId
        ? {
          cursor: { id: options.beforeId },
          skip: 1,
        }
        : {}),
      select: {
        id: true,
        type: true,
        userId: true,
        clientId: true,
        senderName: true,
        senderAvatarColor: true,
        content: true,
        createdAt: true,
        editedAt: true,
        deletedAt: true,
        replyToId: true,
        replyTo: {
          select: {
            id: true,
            senderName: true,
            content: true,
            deletedAt: true,
          },
        },
        user: {
          select: {
            image: true,
            avatarMode: true,
          },
        },
        mentions: {
          select: {
            userId: true,
          },
        },
        attachments: {
          where: { status: "READY" },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            key: true,
            fileName: true,
            width: true,
            height: true,
            mime: true,
            size: true,
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    pageRows.reverse();

    const activeMessageIds = pageRows
      .filter((r) => !r.deletedAt)
      .map((r) => r.id);

    const reactionsByMessage = new Map<string, ReactionSummary[]>();
    if (activeMessageIds.length > 0) {
      const [grouped, viewerRows] = await Promise.all([
        this.prisma.reaction.groupBy({
          by: ["messageId", "emoji"],
          where: { messageId: { in: activeMessageIds } },
          _count: { _all: true },
        }),
        options.viewerUserId
          ? this.prisma.reaction.findMany({
            where: {
              messageId: { in: activeMessageIds },
              userId: options.viewerUserId,
            },
            select: { messageId: true, emoji: true },
          })
          : Promise.resolve([]),
      ]);

      const viewerSet = new Set(
        viewerRows.map((r) => `${r.messageId}:${r.emoji}`)
      );

      for (const row of grouped) {
        const list = reactionsByMessage.get(row.messageId) ?? [];
        list.push({
          emoji: row.emoji,
          count: row._count._all,
          reactedByMe: viewerSet.has(`${row.messageId}:${row.emoji}`),
        });
        reactionsByMessage.set(row.messageId, list);
      }
    }

    const resolveUrl = options.resolveAttachmentUrl;
    const messages: ChatMessage[] = pageRows.map((row) => {
      const isDeleted = Boolean(row.deletedAt);
      return {
        id: row.id,
        type: row.type === "system" ? "system" : "message",
        sender: row.senderName,
        userId: row.userId ?? undefined,
        clientId: row.clientId ?? undefined,
        avatarColor: row.senderAvatarColor ?? undefined,
        avatarImage: row.user?.image ?? null,
        avatarMode: row.user?.avatarMode ?? "PHOTO",
        mentionedUserIds: isDeleted ? [] : row.mentions.map((m) => m.userId),
        content: isDeleted ? "" : row.content,
        roomId,
        timestamp: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        deletedAt: row.deletedAt?.toISOString() ?? null,
        replyToId: row.replyToId ?? null,
        replyTo: row.replyTo ? buildReplyPreview(row.replyTo) : null,
        reactions: isDeleted ? [] : (reactionsByMessage.get(row.id) ?? []),
        attachments: isDeleted
          ? []
          : row.attachments.map((a) => ({
            id: a.id,
            url: resolveUrl ? resolveUrl(a.key) : `/api/attachments/${a.id}`,
            fileName: a.fileName,
            width: a.width,
            height: a.height,
            mime: a.mime,
            size: a.size,
          })),
      };
    });

    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;
    return { messages, hasMore, nextCursor };
  }

  async createPendingAttachment(input: {
    uploaderId: string;
    roomId: string;
    key: string;
    fileName: string;
    mime: string;
    size: number;
  }): Promise<StoredAttachmentRecord> {
    const room = await this.prisma.room.findUnique({
      where: { slug: input.roomId },
      select: { id: true, slug: true },
    });
    if (!room) {
      throw new Error("Room does not exist.");
    }

    const created = await this.prisma.attachment.create({
      data: {
        uploaderId: input.uploaderId,
        roomId: room.id,
        key: input.key,
        fileName: input.fileName,
        mime: input.mime,
        size: input.size,
        status: "PENDING",
      },
    });

    return {
      id: created.id,
      messageId: created.messageId,
      uploaderId: created.uploaderId,
      roomId: room.slug,
      key: created.key,
      fileName: created.fileName,
      mime: created.mime,
      size: created.size,
      width: created.width,
      height: created.height,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async getAttachmentById(
    attachmentId: string
  ): Promise<StoredAttachmentRecord | null> {
    const row = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: { room: { select: { slug: true } } },
    });
    if (!row) return null;
    return {
      id: row.id,
      messageId: row.messageId,
      uploaderId: row.uploaderId,
      roomId: row.room.slug,
      key: row.key,
      fileName: row.fileName,
      mime: row.mime,
      size: row.size,
      width: row.width,
      height: row.height,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getUserUploadedBytesSince(
    userId: string,
    since: Date
  ): Promise<number> {
    const agg = await this.prisma.attachment.aggregate({
      where: {
        uploaderId: userId,
        status: { not: "DELETED" },
        createdAt: { gte: since },
      },
      _sum: { size: true },
    });
    return agg._sum.size ?? 0;
  }

  async markAttachmentReady(
    attachmentId: string,
    verified: { mime: string; size: number; width: number; height: number }
  ): Promise<StoredAttachmentRecord | null> {
    const existing = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { id: true, status: true },
    });
    if (!existing || existing.status !== "PENDING") return null;

    const updated = await this.prisma.attachment.update({
      where: { id: attachmentId },
      data: {
        status: "READY",
        mime: verified.mime,
        size: verified.size,
        width: verified.width,
        height: verified.height,
      },
      include: { room: { select: { slug: true } } },
    });

    return {
      id: updated.id,
      messageId: updated.messageId,
      uploaderId: updated.uploaderId,
      roomId: updated.room.slug,
      key: updated.key,
      fileName: updated.fileName,
      mime: updated.mime,
      size: updated.size,
      width: updated.width,
      height: updated.height,
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAttachmentDeleted(attachmentId: string): Promise<void> {
    await this.prisma.attachment.updateMany({
      where: { id: attachmentId },
      data: { status: "DELETED", messageId: null },
    });
  }

  async validateAndPrepareAttachments(
    attachmentIds: string[],
    uploaderId: string,
    roomId: string
  ): Promise<ValidateAttachmentsResult> {
    const uniqueIds = Array.from(new Set(attachmentIds));
    if (uniqueIds.length !== attachmentIds.length) {
      return { ok: false, error: "Duplicate attachment ID." };
    }

    const rows = await this.prisma.attachment.findMany({
      where: { id: { in: uniqueIds } },
      include: { room: { select: { slug: true } } },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));

    const valid: StoredAttachmentRecord[] = [];
    for (const id of uniqueIds) {
      const row = byId.get(id);
      if (!row) return { ok: false, error: "Attachment not found." };
      if (row.uploaderId !== uploaderId) {
        return {
          ok: false,
          error: "Forbidden: attachment belongs to another user.",
        };
      }
      if (row.room.slug !== roomId) {
        return { ok: false, error: "Attachment belongs to a different room." };
      }
      if (row.status !== "READY") {
        return { ok: false, error: "Attachment is not ready." };
      }
      if (row.messageId !== null) {
        return {
          ok: false,
          error: "Attachment is already linked to another message.",
        };
      }
      valid.push({
        id: row.id,
        messageId: row.messageId,
        uploaderId: row.uploaderId,
        roomId: row.room.slug,
        key: row.key,
        fileName: row.fileName,
        mime: row.mime,
        size: row.size,
        width: row.width,
        height: row.height,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      });
    }

    return { ok: true, attachments: valid };
  }

  async attachToMessage(
    messageId: string,
    attachmentIds: string[]
  ): Promise<void> {
    if (attachmentIds.length === 0) return;
    await this.prisma.attachment.updateMany({
      where: {
        id: { in: attachmentIds },
        status: "READY",
        messageId: null,
      },
      data: { messageId },
    });
  }

  async listStalePendingAttachments(
    olderThan: Date,
    limit: number
  ): Promise<Array<{ id: string; key: string }>> {
    return this.prisma.attachment.findMany({
      where: {
        status: "PENDING",
        createdAt: { lt: olderThan },
      },
      take: limit,
      select: { id: true, key: true },
    });
  }

  async listDeletedAttachments(
    limit: number
  ): Promise<Array<{ id: string; key: string }>> {
    return this.prisma.attachment.findMany({
      where: { status: "DELETED" },
      take: limit,
      select: { id: true, key: true },
    });
  }

  async purgeAttachmentRecord(attachmentId: string): Promise<void> {
    await this.prisma.attachment.deleteMany({
      where: { id: attachmentId },
    });
  }

  async markReadForward(
    roomId: string,
    userId: string,
    messageId: string
  ): Promise<MarkReadResult | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return null;

    const targetMsg = await this.prisma.message.findFirst({
      where: { id: messageId, roomId: room.id },
      select: { id: true, createdAt: true },
    });
    if (!targetMsg) return null;

    const membership = await this.prisma.membership.upsert({
      where: { userId_roomId: { userId, roomId: room.id } },
      update: {},
      create: { userId, roomId: room.id, role: "member", lastReadAt: new Date() },
      include: {
        lastReadMessage: { select: { id: true, createdAt: true } },
      },
    });

    if (membership.lastReadMessage) {
      const currMs = membership.lastReadMessage.createdAt.getTime();
      const targetMs = targetMsg.createdAt.getTime();
      const isForward =
        targetMs > currMs ||
        (targetMs === currMs && targetMsg.id > membership.lastReadMessage.id);

      if (!isForward) {
        return {
          updated: false,
          lastReadMessageId: membership.lastReadMessage.id,
          readAt: membership.lastReadAt.toISOString(),
        };
      }
    }

    const now = new Date();
    const nextReadAt =
      targetMsg.createdAt.getTime() > now.getTime() ? targetMsg.createdAt : now;

    const updated = await this.prisma.membership.update({
      where: { id: membership.id },
      data: {
        lastReadMessageId: targetMsg.id,
        lastReadAt:
          nextReadAt.getTime() > membership.lastReadAt.getTime()
            ? nextReadAt
            : membership.lastReadAt,
      },
      select: {
        lastReadMessageId: true,
        lastReadAt: true,
      },
    });

    return {
      updated: true,
      lastReadMessageId: updated.lastReadMessageId ?? targetMsg.id,
      readAt: updated.lastReadAt.toISOString(),
    };
  }

  async markAllRoomsRead(userId: string): Promise<void> {
    const now = new Date();
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: { id: true, roomId: true },
    });

    await Promise.all(
      memberships.map(async (m) => {
        const latest = await this.prisma.message.findFirst({
          where: { roomId: m.roomId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true },
        });
        await this.prisma.membership.update({
          where: { id: m.id },
          data: {
            lastReadAt: now,
            ...(latest ? { lastReadMessageId: latest.id } : {}),
          },
        });
      })
    );
  }

  async getUnreadCountsForUser(userId: string): Promise<RoomUnreadCount[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{ room_slug: string; unread: bigint; mentions: bigint }>
    >`
      SELECT
        r."slug" AS room_slug,
        COUNT(m."id") AS unread,
        COUNT(mm."id") AS mentions
      FROM "Membership" mem
      INNER JOIN "Room" r ON r."id" = mem."roomId"
      LEFT JOIN "Message" lrm ON lrm."id" = mem."lastReadMessageId"
      LEFT JOIN "Message" m
        ON m."roomId" = mem."roomId"
        AND m."type" = 'message'
        AND m."deletedAt" IS NULL
        AND (m."userId" IS NULL OR m."userId" <> ${userId})
        AND (
          (lrm."id" IS NOT NULL AND (m."createdAt" > lrm."createdAt" OR (m."createdAt" = lrm."createdAt" AND m."id" > lrm."id")))
          OR (lrm."id" IS NULL AND m."createdAt" > mem."lastReadAt")
        )
      LEFT JOIN "MessageMention" mm
        ON mm."messageId" = m."id"
        AND mm."userId" = ${userId}
      WHERE mem."userId" = ${userId}
        AND (r."isDirect" = false OR mem."hiddenAt" IS NULL)
      GROUP BY r."slug"
    `;

    return rows.map((row) => ({
      roomId: row.room_slug,
      unread: Number(row.unread),
      mentions: Number(row.mentions),
    }));
  }

  async getUserLastReadMessageId(
    roomId: string,
    userId: string
  ): Promise<string | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return null;

    const membership = await this.prisma.membership.findUnique({
      where: { userId_roomId: { userId, roomId: room.id } },
      select: { lastReadMessageId: true },
    });
    return membership?.lastReadMessageId ?? null;
  }

  async getRoomReadStates(
    roomId: string,
    requesterId: string,
    requesterReadReceipts: boolean
  ): Promise<RoomReadState[]> {
    if (!requesterReadReceipts) return [];

    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true },
    });
    if (!room) return [];

    const rows = await this.prisma.membership.findMany({
      where: {
        roomId: room.id,
        userId: { not: requesterId },
        lastReadMessageId: { not: null },
        user: { readReceipts: true },
      },
      select: {
        userId: true,
        lastReadMessageId: true,
        lastReadAt: true,
        user: {
          select: {
            name: true,
            avatarColor: true,
            image: true,
            avatarMode: true,
          },
        },
      },
    });

    return rows
      .filter((r): r is typeof r & { lastReadMessageId: string } =>
        Boolean(r.lastReadMessageId)
      )
      .map((r) => ({
        userId: r.userId,
        username: r.user.name?.trim() || "User",
        avatarColor: r.user.avatarColor || "#6366f1",
        avatarImage: r.user.image ?? null,
        avatarMode: r.user.avatarMode ?? "PHOTO",
        lastReadMessageId: r.lastReadMessageId,
        readAt: r.lastReadAt.toISOString(),
      }));
  }

  async startOrOpenDm(
    requesterId: string,
    targetUserId: string
  ): Promise<StartDmResult> {
    if (requesterId === targetUserId) {
      return { ok: false, error: "Cannot start this conversation." };
    }

    const dmKey = buildDmKey(requesterId, targetUserId);

    // 1) Reopening an EXISTING DM is always allowed for its two members
    const existing = await this.prisma.room.findUnique({
      where: { dmKey },
      select: { id: true, slug: true, isDirect: true },
    });
    if (existing && existing.isDirect) {
      const callerMem = await this.prisma.membership.findUnique({
        where: { userId_roomId: { userId: requesterId, roomId: existing.id } },
        select: { id: true },
      });
      if (!callerMem) {
        return { ok: false, error: "Cannot start this conversation." };
      }
      await this.prisma.membership.update({
        where: { id: callerMem.id },
        data: { hiddenAt: null },
      });
      const dm = await this.getDmSummaryForUser(existing.slug, requesterId);
      if (!dm) {
        return { ok: false, error: "Cannot start this conversation." };
      }
      return { ok: true, dm, created: false };
    }

    // 2) Creating a NEW DM requires target to exist AND share at least one non-direct room
    const sharedMembership = await this.prisma.membership.findFirst({
      where: {
        userId: targetUserId,
        room: {
          isDirect: false,
          memberships: { some: { userId: requesterId } },
        },
      },
      select: { id: true },
    });
    if (!sharedMembership) {
      return { ok: false, error: "Cannot start this conversation." };
    }

    const slug = buildDmSlug();
    const now = new Date();

    try {
      const created = await this.prisma.room.create({
        data: {
          slug,
          name: "",
          description: "",
          isPrivate: true,
          isDirect: true,
          dmKey,
          ownerId: null,
          memberships: {
            create: [
              { userId: requesterId, role: "initiator", lastReadAt: now },
              { userId: targetUserId, role: "member", lastReadAt: now },
            ],
          },
        },
        select: { slug: true },
      });
      const dm = await this.getDmSummaryForUser(created.slug, requesterId);
      if (!dm) {
        return { ok: false, error: "Cannot start this conversation." };
      }
      return { ok: true, dm, created: true };
    } catch (err) {
      // Concurrent start_dm race resolved by unique constraint on Room.dmKey
      if (isUniqueConstraintError(err)) {
        const winner = await this.prisma.room.findUnique({
          where: { dmKey },
          select: { id: true, slug: true },
        });
        if (winner) {
          await this.prisma.membership.updateMany({
            where: { roomId: winner.id, userId: requesterId },
            data: { hiddenAt: null },
          });
          const dm = await this.getDmSummaryForUser(winner.slug, requesterId);
          if (dm) {
            return { ok: true, dm, created: false };
          }
        }
      }
      throw err;
    }
  }

  async getDmsForUser(userId: string): Promise<DmSummary[]> {
    const memberships = await this.prisma.membership.findMany({
      where: {
        userId,
        hiddenAt: null,
        room: { isDirect: true },
      },
      select: {
        role: true,
        room: {
          select: {
            slug: true,
            createdAt: true,
            memberships: {
              select: {
                userId: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    image: true,
                    avatarColor: true,
                    avatarMode: true,
                  },
                },
              },
            },
            // Uses (roomId, createdAt DESC) index; never scans full message table
            messages: {
              where: { type: "message" },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { createdAt: true },
            },
          },
        },
      },
    });

    const visibleRows = memberships.filter((m) => {
      const hasMessage = m.room.messages.length > 0;
      return hasMessage || m.role === "initiator";
    });

    const peerIds: string[] = [];
    for (const row of visibleRows) {
      const peer = row.room.memberships.find((mem) => mem.userId !== userId);
      if (peer) peerIds.push(peer.userId);
    }

    // Online presence is visible to DM peers regardless of readReceipts
    const onlineSet = await this.presence.getOnlineUserIds(peerIds);

    const summaries: DmSummary[] = [];
    for (const row of visibleRows) {
      const peerMem = row.room.memberships.find((mem) => mem.userId !== userId);
      if (!peerMem) continue;
      summaries.push({
        id: row.room.slug,
        peer: {
          id: peerMem.user.id,
          name: peerMem.user.name?.trim() || "User",
          image: peerMem.user.image ?? null,
          avatarColor: peerMem.user.avatarColor || "#6366f1",
          avatarMode: peerMem.user.avatarMode ?? "PHOTO",
          online: onlineSet.has(peerMem.user.id),
        },
        lastMessageAt: row.room.messages[0]?.createdAt.toISOString() ?? null,
        createdAt: row.room.createdAt.toISOString(),
      });
    }

    summaries.sort((a, b) => {
      const aMs = new Date(a.lastMessageAt ?? a.createdAt).getTime();
      const bMs = new Date(b.lastMessageAt ?? b.createdAt).getTime();
      return bMs - aMs;
    });

    return summaries;
  }

  async getDmSummaryForUser(
    roomId: string,
    viewerUserId: string
  ): Promise<DmSummary | null> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: {
        slug: true,
        isDirect: true,
        createdAt: true,
        memberships: {
          select: {
            userId: true,
            user: {
              select: {
                id: true,
                name: true,
                image: true,
                avatarColor: true,
                avatarMode: true,
              },
            },
          },
        },
        messages: {
          where: { type: "message" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    if (!room || !room.isDirect) return null;
    const isMember = room.memberships.some((m) => m.userId === viewerUserId);
    if (!isMember) return null;
    const peerMem = room.memberships.find((m) => m.userId !== viewerUserId);
    if (!peerMem) return null;

    const online = await this.presence.isUserOnline(peerMem.user.id);
    return {
      id: room.slug,
      peer: {
        id: peerMem.user.id,
        name: peerMem.user.name?.trim() || "User",
        image: peerMem.user.image ?? null,
        avatarColor: peerMem.user.avatarColor || "#6366f1",
        avatarMode: peerMem.user.avatarMode ?? "PHOTO",
        online,
      },
      lastMessageAt: room.messages[0]?.createdAt.toISOString() ?? null,
      createdAt: room.createdAt.toISOString(),
    };
  }

  async getDmPeerUserIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.membership.findMany({
      where: {
        userId: { not: userId },
        room: {
          isDirect: true,
          memberships: { some: { userId } },
        },
      },
      select: { userId: true },
    });
    return Array.from(new Set(rows.map((r) => r.userId)));
  }

  async hideDmForUser(roomId: string, userId: string): Promise<boolean> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isDirect: true },
    });
    if (!room || !room.isDirect) return false;

    const updated = await this.prisma.membership.updateMany({
      where: { roomId: room.id, userId },
      data: { hiddenAt: new Date() },
    });
    return updated.count > 0;
  }

  async unhideDmParticipants(roomId: string): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { slug: roomId },
      select: { id: true, isDirect: true },
    });
    if (!room || !room.isDirect) return;

    await this.prisma.membership.updateMany({
      where: { roomId: room.id, hiddenAt: { not: null } },
      data: { hiddenAt: null },
    });
  }

  async searchUsersForDm(
    requesterId: string,
    query: string,
    limit: number
  ): Promise<DmUserSummary[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const escaped = escapeLikePattern(trimmed);
    const pattern = `%${escaped}%`;

    // Shared-room users only (option b); escapes LIKE wildcards; NEVER selects email
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string | null;
        image: string | null;
        avatarColor: string;
        avatarMode: AvatarMode;
      }>
    >`
      SELECT DISTINCT
        u."id",
        u."name",
        u."image",
        u."avatarColor",
        u."avatarMode"
      FROM "User" u
      INNER JOIN "Membership" m_peer ON m_peer."userId" = u."id"
      INNER JOIN "Membership" m_me ON m_me."roomId" = m_peer."roomId" AND m_me."userId" = ${requesterId}
      INNER JOIN "Room" r ON r."id" = m_peer."roomId" AND r."isDirect" = false
      WHERE u."id" <> ${requesterId}
        AND u."name" IS NOT NULL
        AND u."name" ILIKE ${pattern} ESCAPE '\'
      ORDER BY u."name" ASC
      LIMIT ${limit}
    `;

    return rows.map((u) => ({
      id: u.id,
      name: u.name?.trim() || "User",
      image: u.image ?? null,
      avatarColor: u.avatarColor || "#6366f1",
      avatarMode: u.avatarMode ?? "PHOTO",
    }));
  }

  async setUserLastRoom(userId: string, roomId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { lastRoomId: roomId },
    });
  }

  async getUserLastRoom(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { lastRoomId: true },
    });
    return user?.lastRoomId ?? null;
  }

  getUser(socketId: string): Promise<UserRecord | undefined> {
    return this.presence.getUser(socketId);
  }

  setUser(user: UserRecord): Promise<void> {
    return this.presence.setUser(user);
  }

  deleteUser(socketId: string): Promise<void> {
    return this.presence.deleteUser(socketId);
  }

  refreshUserPresence(socketId: string): Promise<void> {
    return this.presence.refreshUserPresence(socketId);
  }

  getUserSocketCount(userId: string): Promise<number> {
    return this.presence.getUserSocketCount(userId);
  }

  isUserOnline(userId: string): Promise<boolean> {
    return this.presence.isUserOnline(userId);
  }

  setTyping(
    roomId: string,
    socketId: string,
    username: string
  ): Promise<boolean> {
    return this.presence.setTyping(roomId, socketId, username);
  }

  clearTyping(roomId: string, socketId: string): Promise<boolean> {
    return this.presence.clearTyping(roomId, socketId);
  }

  getTypingUsers(roomId: string): Promise<TypingUser[]> {
    return this.presence.getTypingUsers(roomId);
  }
}
