import { z } from "zod";
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_REACTION_EMOJIS,
  DM_SEARCH_MAX_LENGTH,
  DM_SEARCH_MIN_LENGTH,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_MENTIONS_PER_MESSAGE,
  MAX_MESSAGE_LENGTH,
  MAX_ROOM_DESCRIPTION_LENGTH,
  MAX_ROOM_MEMBERS_QUERY_LIMIT,
  MAX_ROOM_NAME_LENGTH,
  MAX_USERNAME_LENGTH,
} from "./constants";

const roomSlugSchema = z
  .string({ required_error: "Room ID is required." })
  .trim()
  .min(1, "Room ID is required.")
  .max(
    MAX_ROOM_NAME_LENGTH,
    `Room ID must be at most ${MAX_ROOM_NAME_LENGTH} characters.`
  )
  .regex(/^[a-z0-9-_]+$/, "Room ID contains invalid characters.");

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Avatar color must be a valid hex color.");

export const avatarModeSchema = z.enum(["PHOTO", "COLOR"]);

const idTokenSchema = z.string().trim().min(1).max(100);

export const joinRoomSchema = z.object({
  roomId: roomSlugSchema,
});

export const createRoomSchema = z.object({
  name: z
    .string({ required_error: "Enter a valid room name." })
    .trim()
    .min(1, "Enter a valid room name.")
    .max(
      MAX_ROOM_NAME_LENGTH,
      `Room name must be at most ${MAX_ROOM_NAME_LENGTH} characters.`
    ),
  description: z
    .string()
    .trim()
    .max(
      MAX_ROOM_DESCRIPTION_LENGTH,
      `Description must be at most ${MAX_ROOM_DESCRIPTION_LENGTH} characters.`
    )
    .optional(),
  isPrivate: z.boolean().optional(),
});

export const editRoomSchema = z.object({
  roomId: roomSlugSchema,
  name: z
    .string()
    .trim()
    .min(1, "Room name cannot be empty.")
    .max(
      MAX_ROOM_NAME_LENGTH,
      `Room name must be at most ${MAX_ROOM_NAME_LENGTH} characters.`
    )
    .optional(),
  description: z
    .string()
    .trim()
    .max(
      MAX_ROOM_DESCRIPTION_LENGTH,
      `Description must be at most ${MAX_ROOM_DESCRIPTION_LENGTH} characters.`
    )
    .optional(),
  isPrivate: z.boolean().optional(),
});

export const deleteRoomSchema = z.object({
  roomId: roomSlugSchema,
});

export const sendMessageSchema = z
  .object({
    content: z
      .string({ required_error: "Message cannot be empty." })
      .trim()
      .max(
        MAX_MESSAGE_LENGTH,
        `Message must be at most ${MAX_MESSAGE_LENGTH} characters.`
      ),
    clientId: idTokenSchema.optional(),
    replyToId: idTokenSchema.optional(),
    mentionedUserIds: z
      .array(idTokenSchema)
      .max(
        MAX_MENTIONS_PER_MESSAGE,
        `At most ${MAX_MENTIONS_PER_MESSAGE} mentions are allowed per message.`
      )
      .optional(),
    attachmentIds: z
      .array(idTokenSchema)
      .max(
        MAX_ATTACHMENTS_PER_MESSAGE,
        `At most ${MAX_ATTACHMENTS_PER_MESSAGE} attachments are allowed per message.`
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasAttachments = Boolean(
      data.attachmentIds && data.attachmentIds.length > 0
    );
    if (!hasAttachments && data.content.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["content"],
        message: "Message cannot be empty.",
      });
    }
  });

export const requestUploadSchema = z.object({
  roomId: roomSlugSchema,
  fileName: z
    .string({ required_error: "File name is required." })
    .trim()
    .min(1, "File name is required.")
    .max(255, "File name is too long."),
  mime: z.enum(ALLOWED_IMAGE_MIMES, {
    errorMap: () => ({
      message: "Only PNG, JPEG, WebP, and GIF images are allowed.",
    }),
  }),
  size: z
    .number({ required_error: "File size is required." })
    .int("File size must be a whole number of bytes.")
    .min(1, "File cannot be empty.")
    .max(
      MAX_ATTACHMENT_SIZE_BYTES,
      `File size must be at most ${Math.floor(MAX_ATTACHMENT_SIZE_BYTES / (1024 * 1024))} MB.`
    ),
});

export const confirmUploadSchema = z.object({
  attachmentId: idTokenSchema,
});

export const startDmSchema = z.object({
  userId: idTokenSchema,
});

export const searchUsersSchema = z.object({
  query: z
    .string({ required_error: "Search query is required." })
    .trim()
    .min(
      DM_SEARCH_MIN_LENGTH,
      `Enter at least ${DM_SEARCH_MIN_LENGTH} characters to search.`
    )
    .max(
      DM_SEARCH_MAX_LENGTH,
      `Search query must be at most ${DM_SEARCH_MAX_LENGTH} characters.`
    ),
});

export const hideDmSchema = z.object({
  roomId: roomSlugSchema,
});

export const editMessageSchema = z.object({
  messageId: idTokenSchema,
  content: z
    .string({ required_error: "Message cannot be empty." })
    .trim()
    .min(1, "Message cannot be empty.")
    .max(
      MAX_MESSAGE_LENGTH,
      `Message must be at most ${MAX_MESSAGE_LENGTH} characters.`
    ),
  mentionedUserIds: z
    .array(idTokenSchema)
    .max(
      MAX_MENTIONS_PER_MESSAGE,
      `At most ${MAX_MENTIONS_PER_MESSAGE} mentions are allowed per message.`
    )
    .optional(),
});

export const deleteMessageSchema = z.object({
  messageId: idTokenSchema,
});

export const toggleReactionSchema = z.object({
  messageId: idTokenSchema,
  emoji: z.enum(ALLOWED_REACTION_EMOJIS, {
    errorMap: () => ({ message: "Emoji is not in the allowed reactions list." }),
  }),
});

export const loadMoreHistorySchema = z.object({
  roomId: roomSlugSchema,
  cursor: z
    .string({ required_error: "Cursor is required." })
    .trim()
    .min(1, "Cursor is required.")
    .max(100, "Cursor is invalid."),
  limit: z.number().int().min(1).max(50).optional(),
});

export const markReadSchema = z.object({
  roomId: roomSlugSchema,
  messageId: z
    .string({ required_error: "Message ID is required." })
    .trim()
    .min(1, "Message ID is required.")
    .max(100, "Message ID is invalid."),
});

export const markAllReadSchema = z.undefined().or(z.object({}));

export const roomMembersSchema = z.object({
  roomId: roomSlugSchema,
  query: z.string().trim().max(MAX_USERNAME_LENGTH).optional(),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_ROOM_MEMBERS_QUERY_LIMIT)
    .optional(),
});

export const updateProfileSchema = z.object({
  name: z
    .string({ required_error: "Display name is required." })
    .trim()
    .min(1, "Display name is required.")
    .max(
      MAX_USERNAME_LENGTH,
      `Display name must be at most ${MAX_USERNAME_LENGTH} characters.`
    ),
  avatarColor: hexColorSchema,
  avatarMode: avatarModeSchema.optional(),
  readReceipts: z.boolean().optional(),
});

export const typingEventSchema = z.undefined({
  invalid_type_error: "Typing events do not accept a payload.",
});

export function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message || "Invalid request payload.";
}
