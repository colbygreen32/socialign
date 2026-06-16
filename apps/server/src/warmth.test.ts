import { describe, expect, it } from "vitest";
import type { Scenario } from "@socialign/shared/types";
import {
  buildWarmthNote,
  buildWarmthTips,
  isGenericWarmthNote,
  warmthProfileForScenario
} from "@socialign/shared/warmth";

const testCreatedAt = "2026-01-01T00:00:00.000Z";

const coworkerScenario: Scenario = {
  id: "coworker-favor",
  title: "Ask a Coworker for Help",
  voiceId: "voice",
  ttsModelId: "model",
  createdAt: testCreatedAt,
  difficulty: "hard",
  imageUrl: "https://example.com/coworker.png",
  userRole: "Teammate",
  aiRole: "Coworker",
  setting: "Office kitchen before afternoon meetings",
  goal: "Ask clearly for a specific favor and agree on next steps.",
  openingLine: "Oh hey — grabbing a coffee before the afternoon meetings?"
};

describe("warmth feedback helpers", () => {
  it("flags generic warmth notes", () => {
    expect(
      isGenericWarmthNote("There was some connection, but the tone could better match what this scenario called for.")
    ).toBe(true);
    expect(buildWarmthNote(coworkerScenario, [])).toContain("This scenario called for");
  });

  it("names the tone the coworker scenario expects", () => {
    const profile = warmthProfileForScenario(coworkerScenario);
    expect(profile.toneLabel).toContain("collegial");
    expect(profile.expectations.some((item) => /time|appreciation|respectful/i.test(item))).toBe(true);
  });

  it("builds warmth tips that explain the expected tone", () => {
    const tips = buildWarmthTips(coworkerScenario, [
      { id: "1", speaker: "user", text: "I need you to look at this metric before 3." }
    ]);

    expect(tips[0]?.suggestion).toContain("This scenario called for");
    expect(tips[0]?.suggestion).toMatch(/time|appreciation/i);
    expect(tips[0]?.example.length).toBeGreaterThan(10);
  });

  it("does not map pharmacy customers to coffee shop warmth", () => {
    const pharmacyScenario: Scenario = {
      id: "pharmacy-medication-help",
      title: "Pharmacy Medication Help",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: testCreatedAt,
      difficulty: "medium",
      imageUrl: "https://example.com/pharmacy.png",
      userRole: "Customer",
      aiRole: "Pharmacist",
      setting: "Busy pharmacy counter",
      goal: "Explain that you need help with a medication issue and ask about next steps.",
      openingLine: "Hi there — picking up or need help with a prescription?"
    };

    const profile = warmthProfileForScenario(pharmacyScenario);
    expect(profile.toneLabel).toContain("calm and courteous");
    expect(profile.expectations.join(" ")).not.toMatch(/coffee shop/i);

    const note = buildWarmthNote(pharmacyScenario, [
      { id: "1", speaker: "user", text: "I need help with my prescription." }
    ]);
    expect(note).not.toMatch(/coffee shop/i);
    expect(note).toMatch(/busy|counter|pharmac|calm|courteous/i);
  });
});
