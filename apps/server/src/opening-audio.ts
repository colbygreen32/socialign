import type { Scenario, WordTiming } from "@socialign/shared/types";
import { uploadScenarioOpeningAudio } from "./s3";
import { textToSpeech } from "./tts";
import { getElevenLabsVoiceId } from "./voice-profiles";

export interface ScenarioOpeningAudio {
  openingAudioUrl: string;
  openingWordTimings: WordTiming[];
}

export function hasCachedOpeningAudio(scenario: Scenario) {
  return Boolean(scenario.openingAudioUrl);
}

export async function synthesizeAndStoreOpeningAudio(
  scenario: Pick<Scenario, "id" | "openingLine" | "voiceId" | "ttsModelId">
): Promise<ScenarioOpeningAudio> {
  const elevenLabsVoiceId = await getElevenLabsVoiceId(scenario.voiceId);
  const { audioBase64, wordTimings } = await textToSpeech(
    scenario.openingLine,
    elevenLabsVoiceId,
    scenario.ttsModelId
  );
  const audioBuffer = Buffer.from(audioBase64, "base64");
  const openingAudioUrl = await uploadScenarioOpeningAudio(scenario.id, audioBuffer);

  return {
    openingAudioUrl,
    openingWordTimings: wordTimings
  };
}
