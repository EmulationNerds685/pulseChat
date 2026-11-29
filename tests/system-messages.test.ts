import { describe, expect, it } from "vitest";
import { transformSystemMessages } from "@/lib/systemMessages";
import type { ChatMessage } from "@/types/chat";

function sysMsg(id: string, content: string, minutesOffset: number): ChatMessage {
  return {
    id,
    type: "system",
    sender: "System",
    content,
    roomId: "general",
    timestamp: new Date(2026, 10, 29, 10, minutesOffset, 0).toISOString(),
  };
}

function userMsg(id: string, content: string, minutesOffset: number): ChatMessage {
  return {
    id,
    type: "message",
    sender: "Alice",
    userId: "u-1",
    content,
    roomId: "general",
    timestamp: new Date(2026, 10, 29, 10, minutesOffset, 0).toISOString(),
  };
}

describe("transformSystemMessages", () => {
  it("hides the current user's own joined system message while keeping others", () => {
    const msgs = [
      sysMsg("s1", "Alex joined #general", 0),
      sysMsg("s2", "Maya joined #general", 1),
      userMsg("m1", "Hello", 2),
    ];

    const result = transformSystemMessages(msgs, "Alex");
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      kind: "message",
      message: { id: "s2", content: "Maya joined #general" },
    });
    expect(result[1]).toMatchObject({
      kind: "message",
      message: { id: "m1" },
    });
  });

  it("collapses consecutive join + leave for the same user within 5 minutes", () => {
    const msgs = [
      sysMsg("s1", "Techkiee_bot joined #general", 0),
      sysMsg("s2", "Techkiee_bot left #general", 4),
    ];

    const result = transformSystemMessages(msgs, "Alex");
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      kind: "message",
      message: { content: "Techkiee_bot joined and left" },
    });
  });

  it("does not collapse join + leave when more than 5 minutes apart", () => {
    const msgs = [
      sysMsg("s1", "Techkiee_bot joined #general", 0),
      sysMsg("s2", "Techkiee_bot left #general", 6),
    ];

    const result = transformSystemMessages(msgs, "Alex");
    expect(result).toHaveLength(2);
  });

  it("collapses runs of 3+ consecutive system messages into one summary item", () => {
    const msgs = [
      userMsg("m1", "Before", 0),
      sysMsg("s1", "Sam joined #general", 1),
      sysMsg("s2", "Maya joined #general", 2),
      sysMsg("s3", "Sam left the chat", 3),
      sysMsg("s4", "Chris joined #general", 4),
      userMsg("m2", "After", 5),
    ];

    const result = transformSystemMessages(msgs, "Alex");
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ kind: "message", message: { id: "m1" } });
    expect(result[1]).toMatchObject({
      kind: "system-summary",
      label: "4 people joined or left",
    });
    if (result[1].kind === "system-summary") {
      expect(result[1].items).toHaveLength(4);
    }
    expect(result[2]).toMatchObject({ kind: "message", message: { id: "m2" } });
  });
});
