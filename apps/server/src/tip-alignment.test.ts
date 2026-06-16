import { describe, expect, it } from "vitest";
import type { ConversationMessage } from "@socialign/shared/types";
import {
  countSoftenerClusters,
  isMisalignedFluencyTip,
  isMisalignedWarmthTip,
  repairFluencyTip
} from "@socialign/shared/tip-alignment";

const coworkerHistory: ConversationMessage[] = [
  {
    id: "1",
    speaker: "ai",
    text: "Oh hey — grabbing a coffee before the afternoon meetings?"
  },
  {
    id: "2",
    speaker: "user",
    text: "Yeah, the deliverable's looking good. I could use your help looking at it."
  },
  {
    id: "3",
    speaker: "ai",
    text: "Sure — I can take a look at it with you right now if that works."
  },
  {
    id: "4",
    speaker: "user",
    text: "Yeah, I was wondering when you might be available."
  }
];

describe("tip alignment", () => {
  it("does not treat one polite hedge as stacked softeners", () => {
    expect(countSoftenerClusters("I could use your help looking at it.")).toBe(1);
    expect(
      isMisalignedWarmthTip(
        "Avoid stacking multiple softeners when one is enough.",
        "I could use your help looking at it."
      )
    ).toBe(true);
  });

  it("still allows stacked-softener feedback when the quote has multiple hedges", () => {
    expect(
      countSoftenerClusters("I was wondering if you could maybe take a quick look when you have a second.")
    ).toBeGreaterThanOrEqual(2);
    expect(
      isMisalignedWarmthTip(
        "Avoid stacking multiple softeners when one is enough.",
        "I was wondering if you could maybe take a quick look when you have a second."
      )
    ).toBe(false);
  });

  it("rejects filler-heavy fluency feedback without real fillers", () => {
    expect(
      isMisalignedFluencyTip(
        {
          insteadOf: "Yeah, I was wondering when you might be available.",
          suggestion: "Replace filler-heavy setup with a direct ask.",
          example: "Could you take a look at this with me right now?"
        },
        coworkerHistory
      )
    ).toBe(true);
  });

  it("repairs availability follow-ups when the ai already offered immediate time", () => {
    const repaired = repairFluencyTip(
      {
        insteadOf: "Yeah, I was wondering when you might be available.",
        suggestion: "Replace filler-heavy setup with a direct ask.",
        example: "Could you take a look at this with me right now?"
      },
      coworkerHistory
    );

    expect(repaired?.example).toBe("Great — does now still work, or would later this afternoon be better?");
    expect(repaired?.suggestion).toMatch(/already offered immediate availability/i);
  });
});
