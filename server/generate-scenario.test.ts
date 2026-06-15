import { describe, expect, it } from "vitest";
import { createScenarioId, parseGeneratedScenarioDraft, buildScenarioImagePrompt, scenarioImageWidth, scenarioImageHeight } from "./generate-scenario";
import { matchVoice } from "./voices";

describe("scenario generation helpers", () => {
  it("parses a generated scenario draft", () => {
    const draft = parseGeneratedScenarioDraft(
      JSON.stringify({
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
      })
    );

    expect(draft.title).toBe("Farmers Market Chat");
    expect(draft.persona.gender).toBe("female");
  });

  it("creates a stable slug id with suffix", () => {
    const id = createScenarioId("Farmers Market Chat");
    expect(id.startsWith("farmers-market-chat-")).toBe(true);
  });

  it("matches voice based on persona traits", () => {
    const voice = matchVoice({ gender: "female", ageRange: "mature", accent: "american" });
    expect(voice.gender).toBe("female");
    expect(voice.ageRange).toBe("mature");
  });

  it("avoids recently used voices when possible", () => {
    const voice = matchVoice(
      { gender: "female", ageRange: "young", accent: "american" },
      ["EXAVITQu4vr4xnSDxMaL", "MF3mGyEYCl7XYWbV9V6O", "AZnzlk1XvdvUeBnXmlld"]
    );

    expect(voice.voiceId).not.toBe("EXAVITQu4vr4xnSDxMaL");
  });

  it("builds a portrait image prompt matching existing scenario art", () => {
    const prompt = buildScenarioImagePrompt("A farmers market vendor smiling at a produce stall.");
    expect(prompt).toContain("9:19.5");
    expect(prompt).toContain("Vertical portrait");
  });

  it("targets the same portrait dimensions as seeded scenarios", () => {
    expect(scenarioImageWidth).toBe(472);
    expect(scenarioImageHeight).toBe(1024);
  });
});
