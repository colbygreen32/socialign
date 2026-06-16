import { describe, expect, it } from "vitest";
import { buildClearerAlternative, isWeakFluencyExample, normalizeFluencyExample } from "@socialign/shared/fluency-tips";

describe("fluency tip rewrites", () => {
  it("does not reduce a long yeah-prefixed turn to just Yeah", () => {
    const quote =
      "Yeah, the deliverable's looking good. One thing, if you have a second, I do have one thing I need you to take a look at that I've been working on. I have some time right now, if you do, otherwise we can schedule something a little bit later.";

    const example = buildClearerAlternative(quote);

    expect(example).not.toBe("Yeah.");
    expect(example).not.toMatch(/^Yeah[.!?]$/i);
    expect(example.toLowerCase()).toContain("deliverable");
    expect(example.toLowerCase()).toMatch(/look|second|minute|schedule/);
  });

  it("flags discourse-only examples as weak", () => {
    const quote =
      "Yeah, the deliverable's looking good. One thing, if you have a second, I do have one thing I need you to take a look at that I've been working on.";

    expect(isWeakFluencyExample("Yeah.", quote)).toBe(true);
    expect(isWeakFluencyExample(buildClearerAlternative(quote), quote)).toBe(false);
  });

  it("does not add a question mark to statement follow-ups", () => {
    const quote =
      "I'm here for a similar reason. My company sent me here to improve on my leadership skills and gain some perspectives from different people.";

    const example = buildClearerAlternative(quote);

    expect(example).not.toMatch(/\?$/);
    expect(example).toContain("leadership skills");
    expect(example.endsWith(".")).toBe(true);
  });

  it("keeps question marks for actual questions", () => {
    const quote =
      "Yeah, I was wondering what brought you to this session and if you have a minute to chat about leadership.";

    const example = buildClearerAlternative(quote);

    expect(example).toMatch(/\?/);
  });

  it("fixes model examples that end with a stray question mark", () => {
    expect(
      normalizeFluencyExample(
        "I'm here for a similar reason. My company sent me here to improve on my leadership skills and gain some perspectives from different people?"
      )
    ).toMatch(/\.$/);
  });
});
