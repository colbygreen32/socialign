import { describe, expect, it } from "vitest";
import { buildConversation, createConversationId, transcriptForStorage } from "./conversations";

describe("conversation helpers", () => {
  it("creates stable conversation ids from scenario ids", () => {
    const id = createConversationId("farmers-market-chat-abc123");
    expect(id).toMatch(/^conv-farmers-market-chat-abc1-[a-z0-9]{6}$/);
  });

  it("builds a started conversation linked to a user", () => {
    const conversation = buildConversation({
      id: "conv-test",
      scenarioId: "scenario-1",
      scenarioTitle: "Farmers Market Chat",
      userId: "colby-green-7omsib",
      transcript: [{ id: "opening", speaker: "ai", text: "Hey there." }]
    });

    expect(conversation).toMatchObject({
      id: "conv-test",
      userId: "colby-green-7omsib",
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

  it("stores transcript text without word timings and adds per-turn speech wpm", () => {
    expect(
      transcriptForStorage([
        {
          id: "1",
          speaker: "user",
          text: "Hello",
          wordTimings: [{ word: "Hello", start: 0, end: 0.4 }]
        },
        {
          id: "2",
          speaker: "user",
          text: "One two three four five six seven eight nine ten.",
          speechActiveMs: 10_000
        }
      ])
    ).toEqual([
      { id: "1", speaker: "user", text: "Hello" },
      { id: "2", speaker: "user", text: "One two three four five six seven eight nine ten.", speechActiveMs: 10_000, speechWpm: 60 }
    ]);
  });
});
