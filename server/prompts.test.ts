import { describe, expect, it } from "vitest";
import { fillerDeductionFromCount, fluencyWithFillerDeduction } from "../shared/fluency";
import { buildRolePlayPrompt, countFillerTerms, detectFillers, extractFillerOccurrences, fallbackFeedback, parseFeedbackJson } from "./prompts";
import { scenarios } from "./scenarios";
import type { ConversationMessage } from "../shared/types";

const scenario = scenarios[0];

describe("prompt helpers", () => {
  it("builds an in-character role play prompt with the latest user transcript", () => {
    const prompt = buildRolePlayPrompt(
      scenario,
      [{ id: "1", speaker: "ai", text: "I do not think I missed anything." }],
      "I want to talk about the last two handoffs.",
      1
    );

    expect(prompt[0].content).toContain(scenario.aiRole);
    expect(prompt[0].content).toContain(scenario.userRole);
    expect(prompt[0].content).toContain("do not switch roles");
    expect(prompt[1].content).toContain("I want to talk about the last two handoffs.");
    expect(prompt[1].content).toContain("Turn 1 of 3");
  });

  it("detects common and elongated filler terms", () => {
    expect(countFillerTerms("Ummm, I kind of think, you know, uuuhhh, hmmm, this was like late.")).toEqual([
      "um",
      "kind of",
      "you know",
      "uh",
      "hm",
      "like"
    ]);
  });

  it("detects fillers from only user messages", () => {
    expect(
      detectFillers([
        { id: "1", speaker: "ai", text: "Um, I drive most weekends." },
        { id: "2", speaker: "user", text: "Ummm that is like interesting." }
      ])
    ).toEqual(["um", "like"]);
  });

  it("extracts filler occurrences with transcript context from user messages", () => {
    expect(
      extractFillerOccurrences([
        { id: "1", speaker: "ai", text: "Um, I drive most weekends." },
        {
          id: "2",
          speaker: "user",
          text: "Ummm that is like interesting because I was wondering what you enjoy most about driving around the city."
        }
      ])
    ).toEqual([
      {
        term: "um",
        before: "",
        filler: "Ummm",
        after: " that is like interesting because I was wondering…"
      },
      {
        term: "like",
        before: "Ummm that is ",
        filler: "like",
        after: " interesting because I was wondering what you enjo…"
      }
    ]);
  });

  it("parses valid feedback JSON", () => {
    const history = sampleHistory();
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 9.0, note: "Goal met.", tips: [] },
          warmth: { score: 8.6, note: "Warm and appropriate.", tips: [{ suggestion: "Add warmth.", example: "Thanks for helping." }] },
          fluency: { score: 9.0, note: "Smooth and clear.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 8.5, note: "Few fillers.", tips: [{ suggestion: "Pause more.", example: "I wanted to ask about the handoff." }] }
        },
        detectedFillers: ["um"],
        wentWell: ["Opened clearly.", "Stayed polite throughout."],
        couldImprove: ["Pause more.", "Ask a question.", "Extra ignored."]
      }),
      history,
      scenario
    );

    expect(feedback.overallScore).toBe(8.8);
    expect(feedback.wentWell).toHaveLength(2);
    expect(feedback.couldImprove).toHaveLength(3);
    expect(feedback.categories.warmth.tips).toHaveLength(1);
  });

  it("removes category tips when the score is a perfect 10", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 9.5,
        categories: {
          goal: {
            score: 10,
            note: "Perfect.",
            tips: [{ suggestion: "Should be removed.", example: "Nope." }]
          },
          warmth: { score: 9.0, note: "Warm.", tips: [] },
          fluency: { score: 9.0, note: "Smooth.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Great job."],
        couldImprove: ["Keep going."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.goal.tips).toEqual([]);
  });

  it("normalizes accidental 100-point scores to one-decimal 10-point scores", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 91,
        categories: {
          goal: { score: 90, note: "Goal met.", tips: [] },
          warmth: { score: 86, note: "Warm.", tips: [] },
          fluency: { score: 92, note: "Smooth and clear.", tips: [] },
          concision: { score: 93, note: "Focused.", tips: [] },
          fillerWords: { score: 84, note: "Few fillers.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.overallScore).toBe(9.1);
    expect(feedback.categories.fillerWords.score).toBe(8.4);
  });

  it("deducts fluency slightly based on filler count", () => {
    expect(fillerDeductionFromCount(0)).toBe(0);
    expect(fillerDeductionFromCount(1)).toBe(0.2);
    expect(fillerDeductionFromCount(3)).toBe(0.6);
    expect(fillerDeductionFromCount(10)).toBe(1.2);

    const adjusted = fluencyWithFillerDeduction(
      { score: 8.8, note: "Clear delivery.", tips: [] },
      {
        score: 7.2,
        note: "Watch for repeated filler terms such as um.",
        tips: [{ suggestion: "Pause briefly.", example: "I wanted to ask about one thing." }]
      },
      [{ term: "um", before: "", filler: "Um", after: " hello" }]
    );

    expect(adjusted.score).toBe(8.6);
    expect(adjusted.note).toContain("Watch for repeated filler terms");
    expect(adjusted.tips).toHaveLength(1);
  });

  it("merges filler word scoring into fluency when fillers are present", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 8.8, note: "Mostly complete.", tips: [] },
          warmth: { score: 8.6, note: "Warm.", tips: [] },
          fluency: { score: 8.8, note: "Clear delivery.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: {
            score: 7.2,
            note: "Watch for repeated filler terms such as um.",
            tips: [{ suggestion: "Pause briefly.", example: "I wanted to ask about one thing." }]
          }
        },
        detectedFillers: ["um"],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      [{ id: "1", speaker: "user", text: "Um, I was wondering about the workshop." }],
      scenario
    );

    expect(feedback.categories.fluency.score).toBe(8.6);
    expect(feedback.categories.fluency.note).toContain("Watch for repeated filler terms");
    expect(feedback.categories.fluency.tips).toHaveLength(1);
  });

  it("merges deterministic filler detection even when model misses it", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 8.8, note: "Mostly complete.", tips: [] },
          warmth: { score: 8.6, note: "Warm.", tips: [] },
          fluency: { score: 8.8, note: "Clear delivery.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 9.4, note: "The model missed the filler.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      [{ id: "1", speaker: "user", text: "Ummm I was wondering, like, do you enjoy driving?" }],
      scenario
    );

    expect(feedback.detectedFillers).toEqual(["um", "like"]);
    expect(feedback.fillerOccurrences).toHaveLength(2);
  });

  it("falls back when feedback JSON is malformed", () => {
    const feedback = parseFeedbackJson("not json", sampleHistory(), scenario);

    expect(feedback.overallScore).toBeGreaterThan(0);
    expect(feedback.categories.fillerWords.note).toContain("um");
  });

  it("uses scenario-specific tips in fallback feedback", () => {
    const uberScenario = scenarios.find((item) => item.id === "uber-small-talk");
    expect(uberScenario).toBeDefined();

    const feedback = fallbackFeedback(uberScenario!, sampleHistory());
    const allTips = [
      ...feedback.categories.goal.tips,
      ...feedback.categories.warmth.tips,
      ...feedback.categories.fluency.tips,
      ...feedback.categories.concision.tips,
      ...feedback.categories.fillerWords.tips
    ];

    for (const tip of allTips) {
      const combined = `${tip.suggestion} ${tip.example}`.toLowerCase();
      expect(combined).not.toMatch(/dinner|handoff|flag risks|check-in under/);
    }

    expect(feedback.categories.goal.tips[0]?.example).toContain("ride");
    expect(feedback.categories.concision.tips[0]?.example).toContain("drive");
  });

  it("preserves transcript comparison quotes on category tips", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.2,
        categories: {
          goal: {
            score: 7.5,
            note: "Incomplete.",
            tips: [
              {
                suggestion: "Confirm details and ask one question.",
                insteadOf: "Yeah, it's green.",
                example: "Green — checking in for two nights under Colby Green."
              }
            ]
          },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.goal.tips[0]?.insteadOf).toBe("Yeah, it's green.");
  });

  it("creates a usable fallback feedback report", () => {
    const feedback = fallbackFeedback(scenario, sampleHistory());

    expect(feedback.wentWell).toHaveLength(2);
    expect(feedback.couldImprove).toHaveLength(2);
    expect(feedback.categories.goal.tips.length).toBeGreaterThan(0);
  });
});

function sampleHistory(): ConversationMessage[] {
  return [
    { id: "1", speaker: "user", text: "Um, I wanted to talk about the missed handoff." },
    { id: "2", speaker: "ai", text: "I had a lot going on." },
    { id: "3", speaker: "user", text: "I get that, and I need risks flagged earlier." }
  ];
}
