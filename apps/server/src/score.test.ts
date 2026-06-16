import { describe, expect, it } from "vitest";
import { scoreTier } from "@socialign/shared/score";

describe("scoreTier", () => {
  it("uses green for scores at or above 7.5", () => {
    expect(scoreTier(10)).toBe("good");
    expect(scoreTier(7.5)).toBe("good");
  });

  it("uses orange for scores from 5 up to 7.5", () => {
    expect(scoreTier(7.4)).toBe("fair");
    expect(scoreTier(5)).toBe("fair");
  });

  it("uses red for scores below 5", () => {
    expect(scoreTier(4.9)).toBe("low");
    expect(scoreTier(0)).toBe("low");
  });
});
