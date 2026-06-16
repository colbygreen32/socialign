import { describe, expect, it } from "vitest";
import {
  looksMidSentence,
  shouldEndTurnOnSilence,
  silenceEndThresholdMs,
  SILENCE_BASE_MS,
  SILENCE_MAX_MS,
  SILENCE_MID_SENTENCE_MS
} from "@socialign/shared/recording-end";

describe("recording end detection", () => {
  it("treats trailing conjunctions as mid-sentence", () => {
    expect(looksMidSentence("Mostly just want them fitted at the ankles and")).toBe(true);
    expect(looksMidSentence("The company event is next week.")).toBe(false);
  });

  it("uses a longer base silence threshold than before", () => {
    expect(SILENCE_BASE_MS).toBeGreaterThan(1500);
    expect(SILENCE_MID_SENTENCE_MS).toBeGreaterThan(SILENCE_BASE_MS);
    expect(SILENCE_MAX_MS).toBeGreaterThan(SILENCE_MID_SENTENCE_MS);
  });

  it("waits longer when the live hint sounds mid-sentence", () => {
    expect(
      silenceEndThresholdMs({
        interimText: "Mostly at the ankles and",
        activeSpeechMs: 1700
      })
    ).toBe(SILENCE_MID_SENTENCE_MS);
  });

  it("waits longer early in a turn even without live transcript", () => {
    expect(silenceEndThresholdMs({ activeSpeechMs: 1700 })).toBe(SILENCE_MID_SENTENCE_MS);
    expect(silenceEndThresholdMs({ activeSpeechMs: 7000 })).toBe(SILENCE_BASE_MS);
  });

  it("eventually ends after a long pause even when mid-sentence", () => {
    expect(
      shouldEndTurnOnSilence(SILENCE_MAX_MS, {
        interimText: "Mostly at the ankles and",
        activeSpeechMs: 1700
      })
    ).toBe(true);
  });

  it("does not end on a brief pause when still mid-sentence", () => {
    expect(
      shouldEndTurnOnSilence(1800, {
        interimText: "Mostly at the ankles and",
        activeSpeechMs: 1700
      })
    ).toBe(false);
  });
});
