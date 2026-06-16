import type { Voice, VoiceAgeRange, VoiceGender } from "@socialign/shared/types";

export interface SyncedVoiceInput {
  elevenLabsVoiceId: string;
  name: string;
  gender: VoiceGender | null;
  ageRange: VoiceAgeRange | null;
  accent: string | null;
  descriptive: string | null;
  category: string | null;
  syncedAt: string;
}

export function normalizeGender(value?: string): VoiceGender | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "female" || normalized === "male" || normalized === "neutral") {
    return normalized;
  }

  return null;
}

export function normalizeAgeRange(value?: string): VoiceAgeRange | null {
  const normalized = value?.trim().toLowerCase().replace(/-/g, "_").replace(/\s+/g, "_");
  if (normalized === "young") {
    return "young";
  }
  if (normalized === "middle_aged" || normalized === "middleaged" || normalized === "adult") {
    return "adult";
  }
  if (normalized === "old" || normalized === "mature") {
    return "mature";
  }

  return null;
}

export function normalizeAccent(value?: string): string | null {
  const normalized = value?.trim().toLowerCase();
  return normalized || null;
}

export function parseAccountVoice(voice: {
  voice_id?: string;
  name?: string;
  category?: string;
  labels?: Record<string, string>;
}): SyncedVoiceInput | undefined {
  if (!voice.voice_id) {
    return undefined;
  }

  const labels = voice.labels ?? {};
  const descriptive = labels.descriptive ?? labels.description ?? labels.use_case;

  return {
    elevenLabsVoiceId: voice.voice_id,
    name: voice.name?.trim() || voice.voice_id,
    gender: normalizeGender(labels.gender),
    ageRange: normalizeAgeRange(labels.age),
    accent: normalizeAccent(labels.accent),
    descriptive: typeof descriptive === "string" && descriptive.trim() ? descriptive.trim() : null,
    category: voice.category?.trim() || null,
    syncedAt: new Date().toISOString()
  };
}

export function voicePersonalitySummary(voice: Voice) {
  return {
    voiceId: voice.id,
    name: voice.name,
    gender: voice.gender,
    ageRange: voice.ageRange,
    accent: voice.accent,
    descriptive: voice.descriptive,
    category: voice.category
  };
}
