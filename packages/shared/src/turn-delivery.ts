import type { ConversationMessage } from "./types";
import { buildClearerAlternative } from "./fluency-tips";
import { countWords, wpmFromWordsAndMs } from "./pacing";

const LIKELY_CUTOFF_MAX_ACTIVE_MS = 3000;
const LIKELY_CUTOFF_MIN_WPM = 200;
const LIKELY_CUTOFF_MAX_WORDS = 12;
const MIN_SPEECH_ACTIVE_MS = 500;

const ABRUPT_TURN_DEDUCTION = 0.7;
const MAX_ABRUPT_TURN_DEDUCTION = 1.4;

export interface AbruptTurn {
  text: string;
  speechActiveMs: number;
  wpm: number;
  reason: "likely_cutoff" | "partial_reply";
}

export function aiAskedMultipleParts(aiText: string) {
  const questionCount = (aiText.match(/\?/g) ?? []).length;
  if (questionCount >= 2) {
    return true;
  }

  return /\bwhen\b.*\band\b/i.test(aiText) && aiText.includes("?");
}

function answersTiming(text: string) {
  return /\b(next week|tomorrow|tonight|friday|monday|saturday|sunday|event|deadline|by\s+\w+|\d{1,2}\/\d{1,2}|in \d+ (day|week)|when)\b/i.test(
    text
  );
}

function answersMultipleParts(userText: string, aiText: string) {
  if (!aiAskedMultipleParts(aiText)) {
    return true;
  }

  if (/\bwhen\b/i.test(aiText) && !answersTiming(userText)) {
    return false;
  }

  return userText.split(/\s+/).filter(Boolean).length >= 12;
}

function isCompleteShortUtterance(text: string) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes("…") || trimmed.includes("...")) {
    return false;
  }

  if (!/[.!?]$/.test(trimmed)) {
    return false;
  }

  return trimmed.split(/\s+/).filter(Boolean).length >= 4;
}

function isPartialReplyToPriorAi(message: ConversationMessage, history: ConversationMessage[], index: number) {
  const priorAi = [...history.slice(0, index)].reverse().find((entry) => entry.speaker === "ai");
  if (!priorAi) {
    return false;
  }

  const wordCount = countWords(message.text);
  return wordCount <= 10 && aiAskedMultipleParts(priorAi.text) && !answersMultipleParts(message.text, priorAi.text);
}

export function detectAbruptUserTurns(history: ConversationMessage[]) {
  const abrupt: AbruptTurn[] = [];

  for (let index = 0; index < history.length; index += 1) {
    const message = history[index];
    if (message.speaker !== "user") {
      continue;
    }

    const speechActiveMs = message.speechActiveMs;
    if (!speechActiveMs || speechActiveMs < MIN_SPEECH_ACTIVE_MS) {
      continue;
    }

    const wordCount = countWords(message.text);
    const wpm = wpmFromWordsAndMs(wordCount, speechActiveMs);
    if (!wpm) {
      continue;
    }

    if (
      speechActiveMs <= LIKELY_CUTOFF_MAX_ACTIVE_MS &&
      wordCount <= LIKELY_CUTOFF_MAX_WORDS &&
      wpm >= LIKELY_CUTOFF_MIN_WPM
    ) {
      if (isCompleteShortUtterance(message.text) && !isPartialReplyToPriorAi(message, history, index)) {
        continue;
      }

      abrupt.push({
        text: message.text,
        speechActiveMs,
        wpm,
        reason: "likely_cutoff"
      });
      continue;
    }

    const priorAi = [...history.slice(0, index)].reverse().find((entry) => entry.speaker === "ai");
    if (
      priorAi &&
      wordCount <= 10 &&
      aiAskedMultipleParts(priorAi.text) &&
      !answersMultipleParts(message.text, priorAi.text)
    ) {
      abrupt.push({
        text: message.text,
        speechActiveMs,
        wpm,
        reason: "partial_reply"
      });
    }
  }

  return abrupt;
}

export function abruptTurnDeduction(turns: AbruptTurn[]) {
  if (turns.length === 0) {
    return 0;
  }

  return Math.min(MAX_ABRUPT_TURN_DEDUCTION, turns.length * ABRUPT_TURN_DEDUCTION);
}

export function abruptTurnFluencyNote(turns: AbruptTurn[]) {
  if (turns.length === 0) {
    return "";
  }

  const first = turns[0]!;
  const seconds = (first.speechActiveMs / 1000).toFixed(1);

  if (first.reason === "likely_cutoff") {
    return `At least one turn ended after only ${seconds}s of active speech and may have been cut short mid-thought.`;
  }

  return "At least one turn answered only part of a multi-part question, which made that exchange feel clipped.";
}

export function abruptTurnFluencyTip(turn: AbruptTurn, history: ConversationMessage[]) {
  const turnIndex = history.findIndex((message) => message.speaker === "user" && message.text === turn.text);
  const priorAi = turnIndex >= 0 ? [...history.slice(0, turnIndex)].reverse().find((entry) => entry.speaker === "ai") : undefined;

  if (turn.reason === "likely_cutoff") {
    return {
      suggestion:
        "This turn stopped after a very short burst of speech, so your full answer may not have come through. Try to finish the thought in one smooth line.",
      insteadOf: turn.text,
      example: buildClearerAlternative(turn.text)
    };
  }

  return {
    suggestion: "The other person asked about more than one thing, but this turn only addressed part of it.",
    insteadOf: turn.text,
    example: buildClearerAlternative(turn.text)
  };
}
