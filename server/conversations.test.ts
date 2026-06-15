import { describe, expect, it } from "vitest";
import { buildConversation, createConversationId, transcriptForStorage } from "./conversations";
import { getClientIp } from "./client-ip";
import type { Request } from "express";

describe("conversation helpers", () => {
  it("creates stable conversation ids from scenario ids", () => {
    const id = createConversationId("farmers-market-chat-abc123");
    expect(id).toMatch(/^conv-farmers-market-chat-abc1-[a-z0-9]{6}$/);
  });

  it("builds a started conversation linked by ip address", () => {
    const conversation = buildConversation({
      id: "conv-test",
      scenarioId: "scenario-1",
      scenarioTitle: "Farmers Market Chat",
      ipAddress: "23.127.5.161",
      userId: "colby-green-7omsib",
      transcript: [{ id: "opening", speaker: "ai", text: "Hey there." }]
    });

    expect(conversation).toMatchObject({
      id: "conv-test",
      userId: "colby-green-7omsib",
      ipAddress: "23.127.5.161",
      scenarioId: "scenario-1",
      scenarioTitle: "Farmers Market Chat",
      status: "started",
      feedback: null,
      overallScore: null,
      completedUserTurns: 0
    });
    expect(conversation.startedAt).toBeTruthy();
    expect(conversation.completedAt).toBeNull();
  });

  it("stores transcript text without word timings", () => {
    expect(
      transcriptForStorage([
        {
          id: "1",
          speaker: "user",
          text: "Hello",
          wordTimings: [{ word: "Hello", start: 0, end: 0.4 }]
        }
      ])
    ).toEqual([{ id: "1", speaker: "user", text: "Hello" }]);
  });
});

describe("getClientIp", () => {
  it("reads the first forwarded address when present", () => {
    const req = {
      headers: { "x-forwarded-for": "203.0.113.10, 70.41.3.18" },
      ip: "127.0.0.1",
      socket: { remoteAddress: "127.0.0.1" }
    } as unknown as Request;

    expect(getClientIp(req)).toBe("203.0.113.10");
  });

  it("falls back to req.ip", () => {
    const req = {
      headers: {},
      ip: "198.51.100.4",
      socket: { remoteAddress: "127.0.0.1" }
    } as unknown as Request;

    expect(getClientIp(req)).toBe("198.51.100.4");
  });
});
