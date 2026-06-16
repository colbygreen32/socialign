import { describe, expect, it } from "vitest";
import { assessPacing } from "@socialign/shared/pacing";
import { composeFluencyOverviewNote, fluencyWithDeliveryAdjustments } from "@socialign/shared/fluency";

describe("fluency overview notes", () => {
  it("uses a concise pacing sentence on its own", () => {
    expect(composeFluencyOverviewNote("Clear delivery.", assessPacing(194), 0)).toBe(
      "Pace was a little fast (194 WPM), which held back fluency."
    );
  });

  it("combines pacing with a substantive clarity note", () => {
    expect(
      composeFluencyOverviewNote(
        'Some wording was hard to follow on the first listen, especially "Yeah, I was wondering when you might be available."',
        assessPacing(194),
        0
      )
    ).toBe(
      "Pace was a little fast (194 WPM). Some wording was hard to follow on the first listen."
    );
  });

  it("combines pacing, clarity, and abrupt-turn factors", () => {
    expect(
      composeFluencyOverviewNote(
        "Some wording was hard to follow on the first listen.",
        assessPacing(194),
        1
      )
    ).toBe(
      "Pace was a little fast (194 WPM). Some wording was hard to follow on the first listen. One turn was cut short mid-thought."
    );
  });

  it("keeps only clarity when pacing is fine", () => {
    expect(
      composeFluencyOverviewNote(
        'Some wording was hard to follow on the first listen, especially "I could use your help looking at it."',
        assessPacing(130),
        0
      )
    ).toBe("Some wording was hard to follow on the first listen. That held back fluency.");
  });
});
