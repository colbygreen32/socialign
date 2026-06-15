import { describe, expect, it } from "vitest";
import { isPersonaAccent, isSharedVoiceAccent, PERSONA_ACCENTS, SHARED_VOICE_ACCENTS } from "./elevenlabs-accents";

describe("elevenlabs accents", () => {
  it("stores the shared-library accent sample", () => {
    expect(SHARED_VOICE_ACCENTS.length).toBeGreaterThan(90);
    expect(SHARED_VOICE_ACCENTS).toContain("american");
    expect(SHARED_VOICE_ACCENTS).toContain("standard");
  });

  it("limits persona accents to an English-friendly subset", () => {
    expect(PERSONA_ACCENTS).toContain("british");
    expect(PERSONA_ACCENTS).not.toContain("standard");
    for (const accent of PERSONA_ACCENTS) {
      expect(isSharedVoiceAccent(accent)).toBe(true);
    }
  });

  it("validates persona accents", () => {
    expect(isPersonaAccent("american")).toBe(true);
    expect(isPersonaAccent("neutral")).toBe(false);
    expect(isPersonaAccent("seoul")).toBe(false);
  });
});
