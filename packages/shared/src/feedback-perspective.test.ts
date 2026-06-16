import { describe, expect, it } from "vitest";
import { sanitizeFeedbackPerspectiveText } from "./feedback-perspective";
import type { ConversationMessage, Scenario } from "./types";

const scenario: Scenario = {
  id: "conference-networking",
  title: "Conference Networking",
  voiceId: "voice-1",
  ttsModelId: "tts-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  difficulty: "medium",
  userRole: "Attendee",
  aiRole: "Fellow attendee",
  setting: "Conference",
  goal: "Network",
  openingLine: "Mind if I join you?"
};

const history: ConversationMessage[] = [
  {
    id: "turn-2",
    speaker: "user",
    text: "I'm Colby, by the way. It's really nice to meet you."
  }
];

describe("sanitizeFeedbackPerspectiveText", () => {
  it("rewrites bullets that treat the user's spoken name as the other person", () => {
    expect(
      sanitizeFeedbackPerspectiveText(
        "You built on what Colby shared by asking about his company and showing interest in Zeke.",
        scenario,
        history
      )
    ).toBe("You built on what they shared by asking about their company and showing interest in Zeke.");
  });

  it("does not credit asking about the other person's company without a clear user question", () => {
    expect(
      sanitizeFeedbackPerspectiveText("You introduced yourself and asked about their company.", scenario, [
        { id: "turn-1", speaker: "user", text: "How about you?" }
      ])
    ).toBe("You introduced yourself and responded when they shared about their work.");
  });
});
