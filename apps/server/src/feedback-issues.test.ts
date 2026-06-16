import { describe, expect, it } from "vitest";
import { parseFeedbackIssueTarget } from "./feedback-issues";

describe("parseFeedbackIssueTarget", () => {
  it("accepts category targets", () => {
    expect(parseFeedbackIssueTarget({ type: "category", category: "goal" })).toEqual({
      type: "category",
      category: "goal"
    });
  });

  it("accepts tip targets", () => {
    expect(parseFeedbackIssueTarget({ type: "tip", category: "fluency", tipIndex: 2 })).toEqual({
      type: "tip",
      category: "fluency",
      tipIndex: 2
    });
  });

  it("accepts summary section targets", () => {
    expect(parseFeedbackIssueTarget({ type: "wentWell" })).toEqual({ type: "wentWell" });
    expect(parseFeedbackIssueTarget({ type: "couldImprove" })).toEqual({ type: "couldImprove" });
    expect(parseFeedbackIssueTarget({ type: "transcript" })).toEqual({ type: "transcript" });
  });

  it("accepts transcript turn targets", () => {
    expect(parseFeedbackIssueTarget({ type: "transcriptTurn", turnIndex: 2, messageId: "user-turn-2" })).toEqual({
      type: "transcriptTurn",
      turnIndex: 2,
      messageId: "user-turn-2"
    });
  });

  it("rejects invalid targets", () => {
    expect(() => parseFeedbackIssueTarget({ type: "transcriptTurn", turnIndex: 0, messageId: "user-turn-1" })).toThrow(
      /Turn index/
    );
    expect(() => parseFeedbackIssueTarget({ type: "category", category: "invalid" })).toThrow(/Unknown feedback category/);
    expect(() => parseFeedbackIssueTarget({ type: "tip", category: "goal", tipIndex: -1 })).toThrow(/Tip index/);
    expect(() => parseFeedbackIssueTarget({ type: "note", category: "goal" })).toThrow(/Target type/);
  });
});
