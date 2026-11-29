import { z } from "zod";

const roomSlugSchema = z
  .string({ required_error: "Room ID is required." })
  .trim()
  .min(1, "Room ID is required.")
  .max(24, "Room ID must be at most 24 characters.")
  .regex(/^[a-z0-9-_]+$/, "Room ID contains invalid characters.");

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Avatar color must be a valid hex color.");

export const joinRoomSchema = z.object({
  roomId: roomSlugSchema,
});

export const createRoomSchema = z.object({
  name: z
    .string({ required_error: "Enter a valid room name." })
    .trim()
    .min(1, "Enter a valid room name.")
    .max(24, "Room name must be at most 24 characters."),
  description: z
    .string()
    .trim()
    .max(80, "Description must be at most 80 characters.")
    .optional(),
  isPrivate: z.boolean().optional(),
});

export const editRoomSchema = z.object({
  roomId: roomSlugSchema,
  name: z
    .string()
    .trim()
    .min(1, "Room name cannot be empty.")
    .max(24, "Room name must be at most 24 characters.")
    .optional(),
  description: z
    .string()
    .trim()
    .max(80, "Description must be at most 80 characters.")
    .optional(),
  isPrivate: z.boolean().optional(),
});

export const deleteRoomSchema = z.object({
  roomId: roomSlugSchema,
});

export const sendMessageSchema = z.object({
  content: z
    .string({ required_error: "Message cannot be empty." })
    .trim()
    .min(1, "Message cannot be empty.")
    .max(2000, "Message must be at most 2000 characters."),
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

export const updateProfileSchema = z.object({
  name: z
    .string({ required_error: "Display name is required." })
    .trim()
    .min(1, "Display name is required.")
    .max(24, "Display name must be at most 24 characters."),
  avatarColor: hexColorSchema,
});

export const typingEventSchema = z.undefined({
  invalid_type_error: "Typing events do not accept a payload.",
});

export function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message || "Invalid request payload.";
}
