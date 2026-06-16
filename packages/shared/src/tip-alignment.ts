import type { CategoryTip, ConversationMessage } from "./types";
import { countFillerTerms } from "./fillers";

const SOFTENER_CLUSTERS = [
  /\b(?:i )?could use\b/i,
  /\bi was wondering\b/i,
  /\bwould you mind\b/i,
  /\bwould you\b/i,
  /\bcould you\b/i,
  /\bkind of\b/i,
  /\bsort of\b/i,
  /\b(?:a )?little bit\b/i,
  /\bone thing\b/i,
  /\bif you have(?: a)? (?:second|minute|moment)\b/i,
  /\bmight be\b/i,
  /\bperhaps\b/i,
  /\bmaybe\b/i,
  /\bi'd appreciate if\b/i
];

export function countSoftenerClusters(text: string) {
  return SOFTENER_CLUSTERS.reduce((count, pattern) => (pattern.test(text) ? count + 1 : count), 0);
}

export function normalizeTranscriptQuote(text: string) {
  return text
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function findUserTurnForQuote(quote: string, history: ConversationMessage[]) {
  const normalizedQuote = normalizeTranscriptQuote(quote);
  if (!normalizedQuote) {
    return undefined;
  }

  return history.find(
    (message) =>
      message.speaker === "user" && normalizeTranscriptQuote(message.text).includes(normalizedQuote)
  );
}

export function getPriorAiMessage(quote: string, history: ConversationMessage[]) {
  const userTurn = findUserTurnForQuote(quote, history);
  if (!userTurn) {
    return undefined;
  }

  const userIndex = history.findIndex((message) => message.id === userTurn.id);
  if (userIndex <= 0) {
    return undefined;
  }

  for (let index = userIndex - 1; index >= 0; index -= 1) {
    const message = history[index];
    if (message.speaker === "ai") {
      return message;
    }
  }

  return undefined;
}

export function isMisalignedWarmthTip(suggestion: string, insteadOf?: string) {
  if (!insteadOf?.trim()) {
    return false;
  }

  const normalizedSuggestion = suggestion.toLowerCase();

  if (/stacking multiple|multiple softeners|too many soften/i.test(normalizedSuggestion)) {
    return countSoftenerClusters(insteadOf) < 2;
  }

  if (/over-apologiz/i.test(normalizedSuggestion) && !/\bsorry\b/i.test(insteadOf)) {
    return true;
  }

  return false;
}

function userAskedAboutTiming(text: string) {
  return /\b(when|available|availability|schedule|later today|later this|time do you|might be available)\b/i.test(text);
}

function aiOfferedImmediateAvailability(text: string) {
  return /\b(right now|now if you|time right now|got (?:a )?minute|free now|can (?:take a )?look(?: at it)? now|have time now|i(?:'m| am) free|look at it with you now|take a look right now|i can look|happy to look)\b/i.test(
    text
  );
}

function examplePushesImmediateLook(example: string) {
  return /\b(right now|take a look(?: at (?:it|this))? with me right now|look at (?:it|this) with me right now|do it now|quick look at (?:it|this) right now)\b/i.test(
    example
  );
}

export function isMisalignedFluencyTip(tip: CategoryTip, history: ConversationMessage[]) {
  const insteadOf = tip.insteadOf?.trim();
  const example = tip.example?.trim();
  const suggestion = tip.suggestion?.trim();

  if (!insteadOf) {
    return true;
  }

  if (suggestion && /filler[- ]heavy|too many filler/i.test(suggestion)) {
    const fillers = countFillerTerms(insteadOf);
    const hasObviousFillers = fillers.length > 0 || /\b(um+|uh+|,\s*like\s*,)\b/i.test(insteadOf);
    if (!hasObviousFillers) {
      return true;
    }
  }

  if (!example) {
    return false;
  }

  const priorAi = getPriorAiMessage(insteadOf, history);
  if (!priorAi) {
    return false;
  }

  if (
    userAskedAboutTiming(insteadOf) &&
    aiOfferedImmediateAvailability(priorAi.text) &&
    examplePushesImmediateLook(example)
  ) {
    return true;
  }

  return false;
}

export function buildTimingFollowUpExample(quote: string, priorAiText: string) {
  if (aiOfferedImmediateAvailability(priorAiText) && userAskedAboutTiming(quote)) {
    return "Great — does now still work, or would later this afternoon be better?";
  }

  return "";
}

export function repairFluencyTip(tip: CategoryTip, history: ConversationMessage[]): CategoryTip | null {
  const insteadOf = tip.insteadOf?.trim();
  const example = tip.example?.trim();
  const suggestion = tip.suggestion?.trim();

  if (!insteadOf || !suggestion) {
    return null;
  }

  const priorAi = getPriorAiMessage(insteadOf, history);
  if (priorAi && example) {
    const timingExample = buildTimingFollowUpExample(insteadOf, priorAi.text);
    if (
      timingExample &&
      userAskedAboutTiming(insteadOf) &&
      aiOfferedImmediateAvailability(priorAi.text) &&
      examplePushesImmediateLook(example)
    ) {
      return {
        ...tip,
        example: timingExample,
        suggestion:
          "They already offered immediate availability, so confirm or refine timing instead of opening with a new right-now ask."
      };
    }
  }

  if (isMisalignedFluencyTip(tip, history)) {
    return null;
  }

  return tip;
}
