import { describe, expect, it } from "vitest";
import { toWordTimings } from "./index";

describe("toWordTimings", () => {
  it("groups character alignment into word timings", () => {
    const timings = toWordTimings({
      characters: ["H", "e", "y", ",", " ", "t", "h", "e", "r", "e"],
      character_start_times_seconds: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45],
      character_end_times_seconds: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5]
    });

    expect(timings).toEqual([
      { word: "Hey,", start: 0, end: 0.2 },
      { word: "there", start: 0.25, end: 0.5 }
    ]);
  });
});
