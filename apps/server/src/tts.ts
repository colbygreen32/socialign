import type { WordTiming } from "@socialign/shared/types";

export interface TextToSpeechResult {
  audioBase64: string;
  audioMimeType: string;
  wordTimings: WordTiming[];
}

interface ElevenLabsAlignment {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
}

export function toWordTimings(alignment?: ElevenLabsAlignment): WordTiming[] {
  if (
    !alignment?.characters?.length ||
    !alignment.character_start_times_seconds?.length ||
    !alignment.character_end_times_seconds?.length
  ) {
    return [];
  }

  const timings: WordTiming[] = [];
  let currentWord = "";
  let wordStart: number | null = null;
  let wordEnd = 0;

  alignment.characters.forEach((character, index) => {
    const start = alignment.character_start_times_seconds?.[index];
    const end = alignment.character_end_times_seconds?.[index];
    if (typeof start !== "number" || typeof end !== "number") {
      return;
    }

    if (/\s/.test(character)) {
      if (currentWord && wordStart !== null) {
        timings.push({ word: currentWord, start: wordStart, end: wordEnd });
      }
      currentWord = "";
      wordStart = null;
      return;
    }

    if (wordStart === null) {
      wordStart = start;
    }
    currentWord += character;
    wordEnd = end;
  });

  if (currentWord && wordStart !== null) {
    timings.push({ word: currentWord, start: wordStart, end: wordEnd });
  }

  return timings;
}

export async function textToSpeech(text: string, voiceId: string, modelId: string): Promise<TextToSpeechResult> {
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.75
      }
    })
  });

  if (!response.ok) {
    throw new Error(`ElevenLabs text-to-speech failed: ${await response.text()}`);
  }

  const data = (await response.json()) as {
    audio_base64?: string;
    normalized_alignment?: ElevenLabsAlignment;
    alignment?: ElevenLabsAlignment;
  };

  if (!data.audio_base64) {
    throw new Error("ElevenLabs text-to-speech returned no audio.");
  }

  return {
    audioBase64: data.audio_base64,
    audioMimeType: "audio/mpeg",
    wordTimings: toWordTimings(data.normalized_alignment ?? data.alignment)
  };
}
