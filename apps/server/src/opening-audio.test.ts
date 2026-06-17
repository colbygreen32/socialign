import { describe, expect, it } from "vitest";
import { hasCachedOpeningAudio } from "./opening-audio";
import { coffeeShopScenario } from "./test-fixtures";

describe("hasCachedOpeningAudio", () => {
  it("returns true when openingAudioUrl is set", () => {
    expect(
      hasCachedOpeningAudio({
        ...coffeeShopScenario,
        openingAudioUrl: "https://example.com/scenarios/audio/coffee-shop.mp3"
      })
    ).toBe(true);
  });

  it("returns false when opening audio is missing", () => {
    expect(hasCachedOpeningAudio(coffeeShopScenario)).toBe(false);
  });
});
