import { describe, expect, it } from "vitest";
import {
  isEmojiOnlyMessage,
  parseMessageContent,
} from "@/lib/messageContent";
import {
  formatDateSeparator,
  groupMessages,
} from "@/lib/messageGrouping";
import type { ChatMessage } from "@/types/chat";

function makeMsg(overrides: Partial<ChatMessage> & { id: string }): ChatMessage {
  return {
    type: "message",
    sender: "Alice",
    userId: "u-1",
    content: "hello",
    roomId: "general",
    timestamp: new Date(2026, 10, 29, 10, 0, 0).toISOString(),
    ...overrides,
  };
}

describe("groupMessages", () => {
  const now = new Date(2026, 10, 29, 15, 0, 0); // Nov 29, 2026 local

  it("groups consecutive messages from the same userId within 5 minutes", () => {
    const msgs: ChatMessage[] = [
      makeMsg({
        id: "m1",
        timestamp: new Date(2026, 10, 29, 10, 0, 0).toISOString(),
      }),
      makeMsg({
        id: "m2",
        timestamp: new Date(2026, 10, 29, 10, 3, 0).toISOString(),
      }),
      makeMsg({
        id: "m3",
        timestamp: new Date(2026, 10, 29, 10, 5, 0).toISOString(),
      }),
    ];

    const entries = groupMessages(msgs, now, "en-US");
    expect(entries).toHaveLength(4); // 1 date + 3 messages
    expect(entries[0]).toMatchObject({ kind: "date", label: "Today" });
    expect(entries[1]).toMatchObject({
      kind: "message",
      isFirstInGroup: true,
      isLastInGroup: false,
    });
    expect(entries[2]).toMatchObject({
      kind: "message",
      isFirstInGroup: false,
      isLastInGroup: false,
    });
    expect(entries[3]).toMatchObject({
      kind: "message",
      isFirstInGroup: false,
      isLastInGroup: true,
    });
  });

  it("starts a new group when time gap exceeds 5 minutes", () => {
    const msgs: ChatMessage[] = [
      makeMsg({
        id: "m1",
        timestamp: new Date(2026, 10, 29, 10, 0, 0).toISOString(),
      }),
      makeMsg({
        id: "m2",
        timestamp: new Date(2026, 10, 29, 10, 5, 1).toISOString(),
      }),
    ];

    const entries = groupMessages(msgs, now, "en-US");
    expect(entries[1]).toMatchObject({
      kind: "message",
      isFirstInGroup: true,
      isLastInGroup: true,
    });
    expect(entries[2]).toMatchObject({
      kind: "message",
      isFirstInGroup: true,
      isLastInGroup: true,
    });
  });

  it("breaks groups on local day change and inserts date separators", () => {
    const msgs: ChatMessage[] = [
      makeMsg({
        id: "m-old",
        timestamp: new Date(2026, 10, 10, 12, 0, 0).toISOString(),
      }),
      makeMsg({
        id: "m-weekday",
        timestamp: new Date(2026, 10, 26, 12, 0, 0).toISOString(), // 3 days ago -> Thursday
      }),
      makeMsg({
        id: "m-yest",
        timestamp: new Date(2026, 10, 28, 23, 59, 0).toISOString(),
      }),
      makeMsg({
        id: "m-today",
        timestamp: new Date(2026, 10, 29, 0, 1, 0).toISOString(),
      }),
    ];

    const entries = groupMessages(msgs, now, "en-US");
    const dateLabels = entries
      .filter((e) => e.kind === "date")
      .map((e) => e.label);

    expect(dateLabels).toEqual(["Nov 10", "Thursday", "Yesterday", "Today"]);

    const yestEntry = entries.find(
      (e) => e.kind === "message" && e.message.id === "m-yest"
    );
    const todayEntry = entries.find(
      (e) => e.kind === "message" && e.message.id === "m-today"
    );
    expect(yestEntry).toMatchObject({ isFirstInGroup: true, isLastInGroup: true });
    expect(todayEntry).toMatchObject({ isFirstInGroup: true, isLastInGroup: true });
  });

  it("breaks groups on system messages", () => {
    const msgs: ChatMessage[] = [
      makeMsg({
        id: "m1",
        timestamp: new Date(2026, 10, 29, 10, 0, 0).toISOString(),
      }),
      makeMsg({
        id: "sys1",
        type: "system",
        sender: "System",
        content: "Bob joined #general",
        timestamp: new Date(2026, 10, 29, 10, 1, 0).toISOString(),
      }),
      makeMsg({
        id: "m2",
        timestamp: new Date(2026, 10, 29, 10, 2, 0).toISOString(),
      }),
    ];

    const entries = groupMessages(msgs, now, "en-US");
    expect(entries[1]).toMatchObject({
      kind: "message",
      isFirstInGroup: true,
      isLastInGroup: true,
    });
    expect(entries[2]).toMatchObject({ kind: "system" });
    expect(entries[3]).toMatchObject({
      kind: "message",
      isFirstInGroup: true,
      isLastInGroup: true,
    });
  });

  it("formats date separators for Today, Yesterday, weekday, and month+day", () => {
    expect(formatDateSeparator(new Date(2026, 10, 29, 8, 0), now, "en-US")).toBe(
      "Today"
    );
    expect(formatDateSeparator(new Date(2026, 10, 28, 8, 0), now, "en-US")).toBe(
      "Yesterday"
    );
    expect(formatDateSeparator(new Date(2026, 10, 27, 8, 0), now, "en-US")).toBe(
      "Friday"
    );
    expect(formatDateSeparator(new Date(2026, 10, 1, 8, 0), now, "en-US")).toBe(
      "Nov 1"
    );
  });
});

describe("isEmojiOnlyMessage", () => {
  it("returns true for 1 to 3 emojis including whitespace and ZWJ sequences", () => {
    expect(isEmojiOnlyMessage("🚀")).toBe(true);
    expect(isEmojiOnlyMessage("🚀 ✨ 🔥")).toBe(true);
    expect(isEmojiOnlyMessage("  👍🏽  ")).toBe(true);
    expect(isEmojiOnlyMessage("👨‍👩‍👧‍👦🎉")).toBe(true);
  });

  it("returns false for 4+ emojis, mixed text, digits, or empty strings", () => {
    expect(isEmojiOnlyMessage("🚀✨🔥🎉")).toBe(false);
    expect(isEmojiOnlyMessage("hello 🚀")).toBe(false);
    expect(isEmojiOnlyMessage("123")).toBe(false);
    expect(isEmojiOnlyMessage("   ")).toBe(false);
    expect(isEmojiOnlyMessage("")).toBe(false);
  });
});

describe("parseMessageContent", () => {
  it("parses fenced code blocks with optional language label and inline code", () => {
    const input =
      "Check `parse()`:\n```ts\nconst x = 1;\n```\nDone!";
    const segments = parseMessageContent(input);

    expect(segments).toEqual([
      { type: "text", content: "Check " },
      { type: "inline-code", content: "parse()" },
      { type: "text", content: ":\n" },
      { type: "code-block", content: "const x = 1;", language: "ts" },
      { type: "text", content: "Done!" },
    ]);
  });

  it("renders unclosed code fences as plain text", () => {
    const input = "Here:\n```js\nconst a = 1;";
    const segments = parseMessageContent(input);

    expect(segments).toEqual([{ type: "text", content: input }]);
  });

  it("preserves HTML-like strings as plain text segments", () => {
    const xss = `<img src=x onerror=alert(1)>`;
    const segments = parseMessageContent(`Try ${xss}`);

    expect(segments).toEqual([{ type: "text", content: `Try ${xss}` }]);
  });
});
