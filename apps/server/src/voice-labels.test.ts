import { describe, expect, it } from "vitest";
import type { Voice } from "@socialign/shared/types";
import { normalizeAgeRange, normalizeGender, parseAccountVoice, voicePersonalitySummary } from "./voice-labels";

describe("voice labels", () => {
  it("parses account voice metadata", () => {
    expect(
      parseAccountVoice({
        voice_id: "abc123",
        name: "Rachel",
        category: "premade",
        labels: { gender: "female", age: "young", accent: "American", descriptive: "calm" }
      })
    ).toMatchObject({
      elevenLabsVoiceId: "abc123",
      name: "Rachel",
      gender: "female",
      ageRange: "young",
      accent: "american",
      descriptive: "calm",
      category: "premade"
    });
  });

  it("normalizes label formats", () => {
    expect(normalizeGender("Female")).toBe("female");
    expect(normalizeAgeRange("middle-aged")).toBe("adult");
  });

  it("builds a personality summary for prompts", () => {
    const voice: Voice = {
      id: "674f5c8e3b2a1c9d8e4f5a6b",
      elevenLabsVoiceId: "abc123",
      name: "Rachel",
      gender: "female",
      ageRange: "young",
      accent: "american",
      descriptive: null,
      category: null,
      syncedAt: new Date().toISOString()
    };

    expect(voicePersonalitySummary(voice)).toEqual({
      voiceId: "674f5c8e3b2a1c9d8e4f5a6b",
      name: "Rachel",
      gender: "female",
      ageRange: "young",
      accent: "american",
      descriptive: null,
      category: null
    });
  });
});
