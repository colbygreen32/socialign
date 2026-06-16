import { describe, expect, it } from "vitest";
import { fluencyWithPacingAdjustment } from "@socialign/shared/fluency";
import { assessPacing, fluencyOverviewWithPacing, messageSpeechWpm, pacingDeductionFromWpm, sessionWpm, userTurnWpms, wpmFromWordsAndMs } from "@socialign/shared/pacing";

describe("pacing helpers", () => {
  it("computes wpm from words and active speech milliseconds", () => {
    expect(wpmFromWordsAndMs(12, 6000)).toBe(120);
    expect(wpmFromWordsAndMs(0, 6000)).toBeNull();
  });

  it("aggregates session wpm from total words and active speech time", () => {
    expect(
      sessionWpm([
        { text: "Hi there, nice to meet you.", speechActiveMs: 3000 },
        { text: "I had a quick question about today.", speechActiveMs: 4000 }
      ])
    ).toBe(111);
  });

  it("computes per-turn wpm separately from the session aggregate", () => {
    const turns = userTurnWpms([
      { id: "1", speaker: "user", text: "One two three four five six seven eight nine ten.", speechActiveMs: 10_000 },
      { id: "2", speaker: "user", text: "Mostly just want them fitted at the ankles.", speechActiveMs: 1700 }
    ]);

    expect(turns[0]?.speechWpm).toBe(60);
    expect(turns[1]?.speechWpm).toBe(282);
    expect(sessionWpm([
      { text: turns[0]!.text, speechActiveMs: 10_000 },
      { text: turns[1]!.text, speechActiveMs: 1700 }
    ])).toBe(92);
  });

  it("assigns tiered deductions for pace outside the target band", () => {
    expect(pacingDeductionFromWpm(130)).toBe(0);
    expect(pacingDeductionFromWpm(108)).toBe(0);
    expect(pacingDeductionFromWpm(90)).toBe(0.5);
    expect(pacingDeductionFromWpm(202)).toBe(1.4);
    expect(pacingDeductionFromWpm(210)).toBe(1.4);
    expect(pacingDeductionFromWpm(230)).toBe(1.6);
  });

  it("labels pacing tiers for the fluency chip", () => {
    expect(assessPacing(132).rating).toBe("really_good");
    expect(assessPacing(108).rating).toBe("good");
    expect(assessPacing(90).rating).toBe("medium");
    expect(assessPacing(60).rating).toBe("bad");
    expect(assessPacing(null).rating).toBe("unknown");
  });

  it("writes clear slow-or-fast phrasing for fair and off-pace fluency overviews", () => {
    expect(fluencyOverviewWithPacing(assessPacing(90))).toContain("a little slow");
    expect(fluencyOverviewWithPacing(assessPacing(185))).toContain("a little fast");
    expect(fluencyOverviewWithPacing(assessPacing(60))).toContain("way too slow");
    expect(fluencyOverviewWithPacing(assessPacing(202))).toContain("way too fast");
  });

  it("applies pacing deduction to fluency when speech timing is available", () => {
    const result = fluencyWithPacingAdjustment(
      { score: 8.8, note: "Clear delivery.", tips: [] },
      [{ speaker: "user", id: "1", text: "One two three four five six seven eight nine ten.", speechActiveMs: 10_000 }]
    );

    expect(result.pacingWpm).toBe(60);
    expect(result.pacingRating).toBe("bad");
    expect(result.category.score).toBe(7.2);
    expect(result.category.note).toContain("way too slow");
  });

  it("penalizes very fast pacing more than a small overshoot", () => {
    const fast = fluencyWithPacingAdjustment(
      { score: 9.2, note: "Smooth delivery.", tips: [] },
      [{ speaker: "user", id: "1", text: "One two three four five six seven eight nine ten eleven.", speechActiveMs: 3000 }]
    );

    expect(fast.pacingWpm).toBeGreaterThanOrEqual(200);
    expect(fast.pacingRating).toBe("bad");
    expect(fast.category.score).toBeLessThanOrEqual(7.8);
    expect(fast.category.note).toContain("WPM");
  });
});
