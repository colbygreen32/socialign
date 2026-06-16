import { parseAccountVoice, type SyncedVoiceInput } from "./voice-labels";
import { listVoices, upsertVoices } from "./voice-profiles";
import type { Voice } from "@socialign/shared/types";

interface AccountVoicesResponse {
  voices?: Array<{
    voice_id?: string;
    name?: string;
    category?: string;
    labels?: Record<string, string>;
  }>;
  has_more?: boolean;
  next_page_token?: string | null;
}

export async function fetchAccountVoicesFromElevenLabs(): Promise<SyncedVoiceInput[]> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is required to sync voices.");
  }

  const voices: SyncedVoiceInput[] = [];
  const seen = new Set<string>();
  let nextPageToken: string | undefined;

  do {
    const url = new URL("https://api.elevenlabs.io/v2/voices");
    url.searchParams.set("page_size", "100");
    if (nextPageToken) {
      url.searchParams.set("next_page_token", nextPageToken);
    }

    const response = await fetch(url, {
      headers: {
        "xi-api-key": apiKey,
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`ElevenLabs voice sync failed: ${await response.text()}`);
    }

    const data = (await response.json()) as AccountVoicesResponse;
    for (const voice of data.voices ?? []) {
      const parsed = parseAccountVoice(voice);
      if (!parsed || seen.has(parsed.elevenLabsVoiceId)) {
        continue;
      }

      seen.add(parsed.elevenLabsVoiceId);
      voices.push(parsed);
    }

    nextPageToken = data.has_more && data.next_page_token ? data.next_page_token : undefined;
  } while (nextPageToken);

  return voices;
}

export async function syncVoicesFromElevenLabs(): Promise<Voice[]> {
  const voices = await fetchAccountVoicesFromElevenLabs();
  await upsertVoices(voices);
  return listVoices();
}
