import { describe, expect, it } from "vitest";
import {
  normalizeAgeRange,
  normalizeGender,
  parseSharedVoice,
  pickBestVoice,
  type VoiceCandidate
} from "./voices";

const catalog: VoiceCandidate[] = [
  {
    voiceId: "bella",
    publicOwnerId: "owner-1",
    isAddedByUser: false,
    name: "Bella",
    gender: "female",
    ageRange: "young",
    accent: "american"
  },
  {
    voiceId: "elli",
    publicOwnerId: "owner-2",
    isAddedByUser: false,
    name: "Elli",
    gender: "female",
    ageRange: "young",
    accent: "american"
  },
  {
    voiceId: "matilda",
    publicOwnerId: "owner-3",
    isAddedByUser: false,
    name: "Matilda",
    gender: "female",
    ageRange: "mature",
    accent: "american"
  },
  {
    voiceId: "matilda-british",
    publicOwnerId: "owner-4",
    isAddedByUser: false,
    name: "Matilda",
    gender: "female",
    ageRange: "adult",
    accent: "british"
  },
  {
    voiceId: "drew",
    publicOwnerId: "owner-5",
    isAddedByUser: false,
    name: "Drew",
    gender: "male",
    ageRange: "adult",
    accent: "american"
  }
];

describe("voice matching", () => {
  it("matches voice based on persona traits", () => {
    const voice = pickBestVoice({ gender: "female", ageRange: "mature", accent: "american" }, catalog);
    expect(voice.voiceId).toBe("matilda");
  });

  it("avoids recently used voices when possible", () => {
    const voice = pickBestVoice(
      { gender: "female", ageRange: "young", accent: "american" },
      catalog,
      ["bella"]
    );

    expect(voice.voiceId).not.toBe("bella");
  });

  it("normalizes shared voice fields", () => {
    expect(normalizeGender("Female")).toBe("female");
    expect(normalizeAgeRange("middle-aged")).toBe("adult");
    expect(
      parseSharedVoice({
        public_owner_id: "owner-9",
        voice_id: "abc",
        name: "Rachel",
        gender: "female",
        age: "young",
        accent: "American"
      })
    ).toMatchObject({
      voiceId: "abc",
      publicOwnerId: "owner-9",
      gender: "female",
      ageRange: "young",
      accent: "american"
    });
  });
});
