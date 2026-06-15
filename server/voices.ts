import type { ScenarioVoiceParams } from "../shared/types";

export type PersonaVoiceMatch = Pick<ScenarioVoiceParams, "gender" | "ageRange" | "accent">;

export interface MatchedVoice {
  voiceId: string;
  name: string;
}

export interface VoiceCandidate {
  voiceId: string;
  name: string;
  publicOwnerId: string;
  isAddedByUser: boolean;
  gender?: PersonaVoiceMatch["gender"];
  ageRange?: PersonaVoiceMatch["ageRange"];
  accent?: string;
}

interface SharedVoiceResponse {
  voices?: Array<{
    public_owner_id?: string;
    voice_id?: string;
    name?: string;
    accent?: string;
    gender?: string;
    age?: string;
    is_added_by_user?: boolean | null;
    free_users_allowed?: boolean;
    language?: string | null;
  }>;
  has_more?: boolean;
}

interface SharedVoiceQuery {
  gender?: string;
  age?: string;
  accent?: string;
  language?: string;
}

export async function matchVoice(
  persona: PersonaVoiceMatch,
  usedVoiceIds: string[] = []
): Promise<MatchedVoice> {
  const candidates = await fetchSharedVoicesForPersona(persona);
  if (!candidates.length) {
    throw new Error("ElevenLabs shared voice library returned no matching voices.");
  }

  const match = pickBestVoice(persona, candidates, usedVoiceIds);
  await ensureSharedVoiceAdded(match);
  return { voiceId: match.voiceId, name: match.name };
}

export function pickBestVoice(
  persona: PersonaVoiceMatch,
  candidates: VoiceCandidate[],
  usedVoiceIds: string[] = []
): VoiceCandidate {
  const scored = candidates.map((voice) => ({
    voice,
    score: scoreVoice(persona, voice, usedVoiceIds)
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice ?? candidates[0];
}

export function scoreVoice(
  persona: PersonaVoiceMatch,
  voice: VoiceCandidate,
  usedVoiceIds: string[] = []
): number {
  let score = 0;

  if (voice.gender === persona.gender) {
    score += 4;
  } else if (persona.gender === "neutral") {
    score += 1;
  }

  if (voice.ageRange === persona.ageRange) {
    score += 3;
  } else if (
    voice.ageRange &&
    ((persona.ageRange === "adult" && (voice.ageRange === "young" || voice.ageRange === "mature")) ||
      (persona.ageRange === "young" && voice.ageRange === "adult") ||
      (persona.ageRange === "mature" && voice.ageRange === "adult"))
  ) {
    score += 1;
  }

  if (voice.accent && voice.accent === persona.accent) {
    score += 2;
  }

  if (usedVoiceIds.includes(voice.voiceId)) {
    score -= 3;
  }

  return score;
}

export function parseSharedVoice(voice: {
  public_owner_id?: string;
  voice_id?: string;
  name?: string;
  accent?: string;
  gender?: string;
  age?: string;
  is_added_by_user?: boolean | null;
}): VoiceCandidate | undefined {
  if (!voice.voice_id || !voice.public_owner_id) {
    return undefined;
  }

  return {
    voiceId: voice.voice_id,
    publicOwnerId: voice.public_owner_id,
    isAddedByUser: voice.is_added_by_user ?? false,
    name: voice.name?.trim() || voice.voice_id,
    gender: normalizeGender(voice.gender),
    ageRange: normalizeAgeRange(voice.age),
    accent: normalizeAccent(voice.accent)
  };
}

export function normalizeGender(value?: string): PersonaVoiceMatch["gender"] | undefined {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "female" || normalized === "male" || normalized === "neutral") {
    return normalized;
  }

  return undefined;
}

export function normalizeAgeRange(value?: string): PersonaVoiceMatch["ageRange"] | undefined {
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

  return undefined;
}

export function normalizeAccent(value?: string): string | undefined {
  const normalized = value?.trim().toLowerCase();
  return normalized || undefined;
}

export function personaAgeToApiFilter(ageRange: PersonaVoiceMatch["ageRange"]) {
  if (ageRange === "young") {
    return "young";
  }
  if (ageRange === "adult") {
    return "middle_aged";
  }

  return "old";
}

export function personaGenderToApiFilter(gender: PersonaVoiceMatch["gender"]) {
  if (gender === "neutral") {
    return undefined;
  }

  return gender;
}

async function fetchSharedVoicesForPersona(persona: PersonaVoiceMatch): Promise<VoiceCandidate[]> {
  const attempts: SharedVoiceQuery[] = [
    {
      gender: personaGenderToApiFilter(persona.gender),
      age: personaAgeToApiFilter(persona.ageRange),
      accent: persona.accent,
      language: "en"
    },
    {
      gender: personaGenderToApiFilter(persona.gender),
      accent: persona.accent,
      language: "en"
    },
    {
      gender: personaGenderToApiFilter(persona.gender),
      language: "en"
    },
    { language: "en" }
  ];

  for (const query of attempts) {
    const candidates = await fetchSharedVoices(query);
    if (candidates.length) {
      return candidates;
    }
  }

  return [];
}

async function fetchSharedVoices(query: SharedVoiceQuery, maxPages = 3): Promise<VoiceCandidate[]> {
  const apiKey = requireElevenLabsApiKey();
  const candidates: VoiceCandidate[] = [];
  const seen = new Set<string>();

  for (let page = 0; page < maxPages; page++) {
    const url = new URL("https://api.elevenlabs.io/v1/shared-voices");
    url.searchParams.set("page_size", "100");
    url.searchParams.set("page", String(page));
    url.searchParams.set("language", query.language ?? "en");
    url.searchParams.set("sort", "usage_character_count_1y");

    if (query.gender) {
      url.searchParams.set("gender", query.gender);
    }
    if (query.age) {
      url.searchParams.set("age", query.age);
    }
    if (query.accent) {
      url.searchParams.set("accent", query.accent);
    }

    const response = await fetch(url, {
      headers: {
        "xi-api-key": apiKey,
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`ElevenLabs shared voice lookup failed: ${await response.text()}`);
    }

    const data = (await response.json()) as SharedVoiceResponse;
    for (const voice of data.voices ?? []) {
      if (voice.free_users_allowed === false) {
        continue;
      }

      const candidate = parseSharedVoice(voice);
      if (!candidate || seen.has(candidate.voiceId)) {
        continue;
      }

      seen.add(candidate.voiceId);
      candidates.push(candidate);
    }

    if (!data.has_more) {
      break;
    }
  }

  return candidates;
}

async function ensureSharedVoiceAdded(candidate: VoiceCandidate) {
  if (candidate.isAddedByUser) {
    return;
  }

  const apiKey = requireElevenLabsApiKey();
  const response = await fetch(
    `https://api.elevenlabs.io/v1/voices/add/${encodeURIComponent(candidate.publicOwnerId)}/${encodeURIComponent(candidate.voiceId)}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        new_name: candidate.name
      })
    }
  );

  if (response.ok) {
    return;
  }

  const errorText = await response.text();
  if (response.status === 422 && errorText.toLowerCase().includes("already")) {
    return;
  }

  throw new Error(`ElevenLabs could not add shared voice ${candidate.voiceId}: ${errorText}`);
}

function requireElevenLabsApiKey() {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is required to select a voice for generated scenarios.");
  }

  return apiKey;
}

export function clearVoiceCacheForTests() {
  // Shared voice lookups are not cached yet.
}
