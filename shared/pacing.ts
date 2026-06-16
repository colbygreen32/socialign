import type { ConversationMessage } from "./types";

export type PacingRating = "really_good" | "good" | "medium" | "bad" | "unknown";

export interface PacingAssessment {
  wpm: number | null;
  rating: PacingRating;
  deduction: number;
  chipLabel: string;
  title: string;
  summary: string;
  detail: string;
  tip: string;
}

export const PACING_REALLY_GOOD_MIN = 115;
export const PACING_REALLY_GOOD_MAX = 155;
export const PACING_GOOD_SLOW_MIN = 100;
export const PACING_GOOD_FAST_MAX = 170;
export const PACING_MEDIUM_SLOW_MIN = 80;
export const PACING_MEDIUM_FAST_MAX = 195;

export const PACING_DEDUCTION_MEDIUM = 0.5;
export const PACING_DEDUCTION_BAD = 1.2;
export const PACING_DEDUCTION_EXTREME = 1.6;

function badTierDeduction(wpm: number) {
  if (wpm > PACING_MEDIUM_FAST_MAX) {
    if (wpm >= 220) {
      return PACING_DEDUCTION_EXTREME;
    }

    if (wpm >= 200) {
      return 1.4;
    }

    return PACING_DEDUCTION_BAD;
  }

  if (wpm < PACING_MEDIUM_SLOW_MIN) {
    if (wpm < 65) {
      return PACING_DEDUCTION_EXTREME;
    }

    if (wpm < 75) {
      return 1.4;
    }

    return PACING_DEDUCTION_BAD;
  }

  return PACING_DEDUCTION_BAD;
}

export function countWords(text: string) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }

  return trimmed.split(/\s+/).length;
}

export function wpmFromWordsAndMs(wordCount: number, speechActiveMs: number) {
  if (speechActiveMs <= 0 || wordCount <= 0) {
    return null;
  }

  return Math.round((wordCount / speechActiveMs) * 60_000);
}

export function sessionWpm(userMessages: Array<Pick<ConversationMessage, "text" | "speechActiveMs">>) {
  let totalWords = 0;
  let totalMs = 0;

  for (const message of userMessages) {
    if (!message.speechActiveMs || message.speechActiveMs <= 0) {
      continue;
    }

    totalWords += countWords(message.text);
    totalMs += message.speechActiveMs;
  }

  return wpmFromWordsAndMs(totalWords, totalMs);
}

export function messageSpeechWpm(message: Pick<ConversationMessage, "speaker" | "text" | "speechActiveMs">) {
  if (message.speaker !== "user" || !message.speechActiveMs || message.speechActiveMs <= 0) {
    return undefined;
  }

  return wpmFromWordsAndMs(countWords(message.text), message.speechActiveMs) ?? undefined;
}

export function userTurnWpms(messages: ConversationMessage[]) {
  return messages
    .filter((message) => message.speaker === "user")
    .map((message) => ({
      id: message.id,
      text: message.text,
      speechActiveMs: message.speechActiveMs ?? null,
      speechWpm: messageSpeechWpm(message) ?? null
    }));
}

export function assessPacing(wpm: number | null): PacingAssessment {
  if (wpm === null) {
    return {
      wpm: null,
      rating: "unknown",
      deduction: 0,
      chipLabel: "Pacing · —",
      title: "Speaking pace unavailable",
      summary: "We could not measure your speaking pace for this session.",
      detail:
        "Pace is calculated from active speech time while you were talking. Silence at the start and end of each turn is excluded, but timing was missing or too short to score here.",
      tip: "Try another session and speak naturally after the recording starts."
    };
  }

  if (wpm >= PACING_REALLY_GOOD_MIN && wpm <= PACING_REALLY_GOOD_MAX) {
    return {
      wpm,
      rating: "really_good",
      deduction: 0,
      chipLabel: `${wpm} WPM · Ideal`,
      title: "Ideal speaking pace",
      summary: `${wpm} words per minute is a strong conversational pace for practice scenarios.`,
      detail:
        "This range is easy to follow, sounds confident, and leaves room for natural pauses. We measure pace from active speech time only, so silence before and after you speak is not counted.",
      tip: "Keep this rhythm — clear phrasing matters more than speaking quickly."
    };
  }

  if (
    (wpm >= PACING_GOOD_SLOW_MIN && wpm < PACING_REALLY_GOOD_MIN) ||
    (wpm > PACING_REALLY_GOOD_MAX && wpm <= PACING_GOOD_FAST_MAX)
  ) {
    const direction = wpm < PACING_REALLY_GOOD_MIN ? "a little slow" : "a little fast";
    return {
      wpm,
      rating: "good",
      deduction: 0,
      chipLabel: `${wpm} WPM · Good`,
      title: "Good speaking pace",
      summary: `${wpm} words per minute is ${direction}, but still comfortable for conversation.`,
      detail:
        "You are close to the ideal practice range of 115–155 WPM. This is measured from active speech time, with leading and trailing silence removed from each turn.",
      tip:
        wpm < PACING_REALLY_GOOD_MIN
          ? "Try a slightly brisker delivery without rushing your words."
          : "Try leaving a touch more space between phrases so key points land clearly."
    };
  }

  if (
    (wpm >= PACING_MEDIUM_SLOW_MIN && wpm < PACING_GOOD_SLOW_MIN) ||
    (wpm > PACING_GOOD_FAST_MAX && wpm <= PACING_MEDIUM_FAST_MAX)
  ) {
    const direction = wpm < PACING_GOOD_SLOW_MIN ? "slow" : "fast";
    return {
      wpm,
      rating: "medium",
      deduction: PACING_DEDUCTION_MEDIUM,
      chipLabel: `${wpm} WPM · Fair`,
      title: "Fair speaking pace",
      summary: `${wpm} words per minute is noticeably ${direction} for everyday conversation.`,
      detail:
        "The target practice range is about 115–155 WPM. Medium pacing can make you sound hesitant if too slow, or harder to follow if too fast.",
      tip:
        wpm < PACING_GOOD_SLOW_MIN
          ? "Aim for a steadier flow — short pauses are fine, but keep moving toward your point."
          : "Slow down slightly and emphasize one idea per phrase."
    };
  }

  const direction = wpm < PACING_MEDIUM_SLOW_MIN ? "very slow" : "very fast";
  return {
    wpm,
    rating: "bad",
    deduction: badTierDeduction(wpm),
    chipLabel: `${wpm} WPM · Off pace`,
    title: "Off-pace delivery",
    summary: `${wpm} words per minute is ${direction} for this kind of practice conversation.`,
    detail:
      "Comfortable conversational practice usually falls between 100 and 170 WPM, with 115–155 WPM as the sweet spot. Large gaps from that range make it harder for the other person to stay with you.",
    tip:
      wpm < PACING_MEDIUM_SLOW_MIN
        ? "Practice answering in one or two clear sentences so your pace naturally picks up."
        : "Take a breath between ideas and give the listener time to absorb each point."
  };
}

export function pacingDirectionPhrase(wpm: number, rating: PacingRating) {
  if (rating === "medium") {
    return wpm < PACING_GOOD_SLOW_MIN ? "a little slow" : "a little fast";
  }

  if (rating === "bad") {
    return wpm < PACING_MEDIUM_SLOW_MIN ? "way too slow" : "way too fast";
  }

  return null;
}

export function concisePacingSentence(pacing: PacingAssessment) {
  if (pacing.deduction <= 0 || pacing.wpm === null) {
    return "";
  }

  const direction = pacingDirectionPhrase(pacing.wpm, pacing.rating);
  if (!direction) {
    return `Pace was off (${pacing.wpm} WPM).`;
  }

  return `Pace was ${direction} (${pacing.wpm} WPM).`;
}

export function fluencyOverviewWithPacing(pacing: PacingAssessment) {
  const sentence = concisePacingSentence(pacing);
  if (!sentence) {
    return "";
  }

  return `${sentence.replace(/\.$/, "")}, which held back fluency.`;
}

export function assessSessionPacing(userMessages: Array<Pick<ConversationMessage, "text" | "speechActiveMs">>) {
  return assessPacing(sessionWpm(userMessages));
}

// Backwards-compatible helpers for older tests/callers.
export function pacingDeductionFromWpm(wpm: number | null) {
  return assessPacing(wpm).deduction;
}
