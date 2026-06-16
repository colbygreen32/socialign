import type { ConversationMessage } from "./types";
import { countWords, wpmFromWordsAndMs } from "./pacing";

const LIKELY_CUTOFF_MAX_ACTIVE_MS = 3000;
const LIKELY_CUTOFF_MIN_WPM = 200;
const LIKELY_CUTOFF_MAX_WORDS = 12;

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

export function detectAbruptUserTurns(history: ConversationMessage[]) {
  const abrupt: AbruptTurn[] = [];

  for (let index = 0; index < history.length; index += 1) {
    const message = history[index];
    if (message.speaker !== "user") {
      continue;
    }

    const speechActiveMs = message.speechActiveMs;
    if (!speechActiveMs || speechActiveMs <= 0) {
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
    return `At least one turn ended after only ${seconds}s of active speech, which often means the recorder stopped during a brief pause and your answer may have been cut short in the transcript.`;
  }

  return "At least one turn answered only part of a multi-part question, which made that exchange feel clipped.";
}

export function abruptTurnFluencyTip(turn: AbruptTurn, history: ConversationMessage[]) {
  const turnIndex = history.findIndex((message) => message.speaker === "user" && message.text === turn.text);
  const priorAi = turnIndex >= 0 ? [...history.slice(0, turnIndex)].reverse().find((entry) => entry.speaker === "ai") : undefined;

  if (turn.reason === "likely_cutoff" && priorAi && aiAskedMultipleParts(priorAi.text) && !answersTiming(turn.text)) {
    return {
      suggestion:
        "This turn stopped after a very short burst of speech, so the transcript may be missing the rest of your answer. Try to cover each part of the question before pausing.",
      insteadOf: turn.text,
      example: "Mostly at the ankles, and the company event is next week."
    };
  }

  if (turn.reason === "likely_cutoff") {
    return {
      suggestion:
        "This turn ended after only a brief burst of speech, which often means the recorder stopped while you were still forming your answer.",
      insteadOf: turn.text,
      example: "Mostly at the ankles, and I need them ready before the event next week."
    };
  }

  return {
    suggestion: "The other person asked about more than one thing, but this turn only addressed part of it.",
    insteadOf: turn.text,
    example: "Mostly at the ankles, and the company event is next week."
  };
}
