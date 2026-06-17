import { describe, expect, it } from "vitest";
import { fluencyWithDeliveryAdjustments } from "@socialign/shared/fluency";
import {
  abruptTurnDeduction,
  detectAbruptUserTurns
} from "@socialign/shared/turn-delivery";
import type { ConversationMessage } from "@socialign/shared/types";

const tailorHistory: ConversationMessage[] = [
  { id: "1", speaker: "ai", text: "Hello there—what can I help you with today?" },
  {
    id: "2",
    speaker: "user",
    text: "Hi, I have these pants here that I need altered. I have an event coming up with my company, and I would like to get these more fitted to my ankles if possible.",
    speechActiveMs: 11375
  },
  {
    id: "3",
    speaker: "ai",
    text: "Of course — I can taper the legs for a slimmer fit around the ankles. When is your event, and do you want them fitted all the way down or just slightly narrower?"
  },
  {
    id: "4",
    speaker: "user",
    text: "Mostly just want them fitted at the ankles.",
    speechActiveMs: 1700
  },
  {
    id: "5",
    speaker: "ai",
    text: "Absolutely, I can do a clean taper at the ankles for you. When is the company event, and would you like me to keep the length as-is or take a little off as well?"
  },
  {
    id: "6",
    speaker: "user",
    text: "The company event is next week, and I just want it at the ankles. You don't need to take off anything else. Do you have a price estimate for this?",
    speechActiveMs: 7991
  }
];

describe("turn delivery detection", () => {
  it("flags a short burst of speech that likely ended on pause cutoff", () => {
    const abrupt = detectAbruptUserTurns(tailorHistory);

    expect(abrupt).toHaveLength(1);
    expect(abrupt[0]?.text).toBe("Mostly just want them fitted at the ankles.");
    expect(abrupt[0]?.reason).toBe("likely_cutoff");
    expect(abrupt[0]?.speechActiveMs).toBe(1700);
    expect(abruptTurnDeduction(abrupt)).toBe(0.7);
  });

  it("reduces fluency when a likely cutoff turn is detected", () => {
    const result = fluencyWithDeliveryAdjustments(
      { score: 8.8, note: "Clear delivery.", tips: [] },
      tailorHistory
    );

    expect(result.category.score).toBeLessThanOrEqual(7.7);
    expect(result.category.note).toMatch(/cut short|mid-thought/i);
    expect(result.category.tips[0]?.insteadOf).toBe("Mostly just want them fitted at the ankles.");
    expect(result.category.tips[0]?.example).not.toMatch(/ankles, and I need them ready before the event/i);
    expect(result.category.tips[0]?.suggestion).not.toMatch(/recorder/i);
  });

  it("ignores one-word recording glitches and complete short closing turns", () => {
    const history: ConversationMessage[] = [
      { id: "1", speaker: "ai", text: "Great — start centering the clay and let me know if you get stuck." },
      {
        id: "2",
        speaker: "user",
        text: "That sounds great. I'm excited to get started. Let's do it.",
        speechActiveMs: 2939
      }
    ];

    expect(detectAbruptUserTurns(history)).toEqual([]);
  });
});
