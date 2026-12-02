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
  it("hides all join and leave system pills in public rooms", () => {
    const msgs = [
      sysMsg("s1", "Alex joined #general", 0),
      sysMsg("s2", "Maya joined #general", 1),
      sysMsg("s3", "Maya left #general", 2),
      sysMsg("s4", "Sam left the chat", 3),
      userMsg("m1", "Hello", 4),
    ];

    const result = transformSystemMessages(msgs, "Alex", { isPrivate: false });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      kind: "message",
      message: { id: "m1" },
    });
  });

  it("in private rooms, hides own join and all leave pills while keeping other users' joins", () => {
    const msgs = [
      sysMsg("s1", "Alex joined #secret", 0),
      sysMsg("s2", "Maya joined #secret", 1),
      sysMsg("s3", "Maya left #secret", 2),
      sysMsg("s4", "Sam left the chat", 3),
      userMsg("m1", "Hello", 4),
    ];

    const result = transformSystemMessages(msgs, "Alex", { isPrivate: true });
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      kind: "message",
      message: { id: "s2", content: "Maya joined #secret" },
    });
    expect(result[1]).toMatchObject({
      kind: "message",
      message: { id: "m1" },
    });
  });

  it("never displays 'left' pills in either public or private rooms", () => {
    const msgs = [
      sysMsg("s1", "Techkiee_bot left #general", 1),
      sysMsg("s2", "Techkiee_bot left the chat", 2),
    ];

    expect(transformSystemMessages(msgs, "Alex", { isPrivate: false })).toHaveLength(0);
    expect(transformSystemMessages(msgs, "Alex", { isPrivate: true })).toHaveLength(0);
  });

  it("collapses runs of 3+ consecutive remaining join system messages in private rooms", () => {
    const msgs = [
      userMsg("m1", "Before", 0),
      sysMsg("s1", "Sam joined #secret", 1),
      sysMsg("s2", "Maya joined #secret", 2),
      sysMsg("s3", "Sam left #secret", 3),
      sysMsg("s4", "Chris joined #secret", 4),
      userMsg("m2", "After", 5),
    ];

    const result = transformSystemMessages(msgs, "Alex", { isPrivate: true });
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ kind: "message", message: { id: "m1" } });
    expect(result[1]).toMatchObject({
      kind: "system-summary",
      label: "3 people joined",
    });
    if (result[1].kind === "system-summary") {
      expect(result[1].items).toHaveLength(3);
    }
    expect(result[2]).toMatchObject({ kind: "message", message: { id: "m2" } });
  });
});
