export const SILENCE_BASE_MS = 2800;
export const SILENCE_MID_SENTENCE_MS = 4500;
export const SILENCE_MAX_MS = 7500;
export const MIN_RECORDING_MS = 900;
export const NO_SPEECH_TIMEOUT_MS = 10000;

const MID_SENTENCE_TRAILING_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "at",
  "because",
  "but",
  "for",
  "i",
  "if",
  "in",
  "is",
  "it",
  "like",
  "my",
  "of",
  "or",
  "so",
  "that",
  "the",
  "they",
  "this",
  "to",
  "uh",
  "um",
  "erm",
  "was",
  "we",
  "when",
  "with",
  "you",
  "your"
]);

export function looksMidSentence(text: string) {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }

  if (/[.!?…]["']?$/.test(trimmed)) {
    return false;
  }

  const trailing = trimmed
    .split(/\s+/)
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z']/g, "");

  if (trailing && MID_SENTENCE_TRAILING_WORDS.has(trailing)) {
    return true;
  }

  if (trimmed.length < 24 && !/[.!?]/.test(trimmed)) {
    return true;
  }

  return /\b(and|but|so|because|when|if|that|the|my|your)\s*$/i.test(trimmed);
}

export function silenceEndThresholdMs(options: {
  interimText?: string;
  activeSpeechMs?: number | null;
}) {
  const interimText = options.interimText?.trim() ?? "";
  const activeSpeechMs = options.activeSpeechMs ?? null;

  if (looksMidSentence(interimText)) {
    return SILENCE_MID_SENTENCE_MS;
  }

  if (activeSpeechMs !== null && activeSpeechMs > 0 && activeSpeechMs < 5000) {
    return SILENCE_MID_SENTENCE_MS;
  }

  return SILENCE_BASE_MS;
}

export function shouldEndTurnOnSilence(
  silenceMs: number,
  options: {
    interimText?: string;
    activeSpeechMs?: number | null;
  }
) {
  if (silenceMs >= SILENCE_MAX_MS) {
    return true;
  }

  return silenceMs >= silenceEndThresholdMs(options);
}
