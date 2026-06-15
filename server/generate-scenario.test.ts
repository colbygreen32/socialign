import { describe, expect, it } from "vitest";
import {
  createScenarioId,
  parseGeneratedScenarioDraft,
  buildScenarioImagePrompt,
  resolveScenarioImageModel,
  resolveScenarioImageQuality,
  resolveScenarioImageSize,
  scenarioImageWidth,
  scenarioImageHeight
} from "./generate-scenario";

describe("scenario generation helpers", () => {
  it("parses a generated scenario draft", () => {
    const draft = parseGeneratedScenarioDraft(
      JSON.stringify({
        voiceId: "674f5c8e3b2a1c9d8e4f5a6b",
        title: "Farmers Market Chat",
        difficulty: "easy",
        userRole: "Shopper",
        aiRole: "Vendor",
        setting: "You are at a busy weekend farmers market.",
        goal: "Ask about one product and leave with a recommendation.",
        openingLine: "Welcome in — what caught your eye today?",
        successCriteria: ["Greets naturally", "Asks clearly", "Listens", "Follows up", "Ends warmly"],
        persona: {
          gender: "female",
          ageRange: "mature",
          accent: "american",
          appearance: "A warm Black woman in her 50s wearing a green apron."
        },
        imagePrompt: "Photorealistic portrait of a vendor at a farmers market.",
        differentiationNote: "Different from coffee shop and library scenarios."
      }),
      new Set(["674f5c8e3b2a1c9d8e4f5a6b"])
    );

    expect(draft.voiceId).toBe("674f5c8e3b2a1c9d8e4f5a6b");
    expect(draft.title).toBe("Farmers Market Chat");
    expect(draft.persona.gender).toBe("female");
  });

  it("creates a stable slug id with suffix", () => {
    const id = createScenarioId("Farmers Market Chat");
    expect(id.startsWith("farmers-market-chat-")).toBe(true);
  });

  it("builds a portrait image prompt matching existing scenario art", () => {
    const prompt = buildScenarioImagePrompt("A farmers market vendor smiling at a produce stall.", "Vendor");
    expect(prompt).toContain("9:19.5");
    expect(prompt).toContain("Vertical portrait");
    expect(prompt).toContain("Vendor");
  });

  it("targets the same portrait dimensions as seeded scenarios", () => {
    expect(scenarioImageWidth).toBe(472);
    expect(scenarioImageHeight).toBe(1024);
  });

  it("defaults to mini image generation at low quality", () => {
    expect(resolveScenarioImageModel("")).toBe("gpt-image-1-mini");
    expect(resolveScenarioImageQuality("")).toBe("low");
    expect(resolveScenarioImageSize("")).toBe("1024x1536");
  });

  it("parses image quality overrides", () => {
    expect(resolveScenarioImageQuality("medium")).toBe("medium");
    expect(resolveScenarioImageQuality("high")).toBe("high");
    expect(resolveScenarioImageQuality("invalid")).toBe("low");
  });
});
