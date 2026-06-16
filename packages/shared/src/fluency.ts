import type { ConversationMessage, PacingRating, ScoreCategory } from "./types";
import { assessSessionPacing, concisePacingSentence, type PacingAssessment } from "./pacing";
import {
  abruptTurnDeduction,
  abruptTurnFluencyTip,
  detectAbruptUserTurns
} from "./turn-delivery";

function toOneDecimal(score: number) {
  return Math.round(score * 10) / 10;
}

function isGenericLlmFluencyNote(note: string) {
  const trimmed = note.trim();
  if (!trimmed || /no note provided/i.test(trimmed)) {
    return true;
  }

  return (
    (/clearer phrasing|smoother pacing|would help|easier to follow/i.test(trimmed) && !/["“]/.test(trimmed)) ||
    /^smooth and clear\.?$/i.test(trimmed) ||
    /^clear delivery\.?$/i.test(trimmed)
  );
}

function briefClarityClause(llmNote: string) {
  if (isGenericLlmFluencyNote(llmNote)) {
    return "";
  }

  const withoutQuote = llmNote.replace(/,?\s*especially\s+["“][^"”]+["”]\.?$/i, "").trim();
  if (/hard to follow|unclear|rambling|vague|awkward|indirect|trails off/i.test(withoutQuote)) {
    if (withoutQuote.length <= 85) {
      return withoutQuote.endsWith(".") ? withoutQuote : `${withoutQuote}.`;
    }

    return "Some wording was hard to follow on the first listen.";
  }

  if (withoutQuote.length <= 85 && !/\bwpm\b/i.test(withoutQuote)) {
    return withoutQuote.endsWith(".") ? withoutQuote : `${withoutQuote}.`;
  }

  return "Some phrasing was unclear or indirect.";
}

function briefAbruptClause(abruptTurnCount: number) {
  if (abruptTurnCount <= 0) {
    return "";
  }

  return abruptTurnCount === 1 ? "One turn was cut short mid-thought." : `${abruptTurnCount} turns were cut short mid-thought.`;
}

export function composeFluencyOverviewNote(
  llmNote: string,
  pacing: PacingAssessment,
  abruptTurnCount: number
) {
  const sentences: string[] = [];
  const pacingSentence = concisePacingSentence(pacing);
  if (pacingSentence) {
    sentences.push(pacingSentence);
  }

  const claritySentence = briefClarityClause(llmNote);
  if (claritySentence) {
    sentences.push(claritySentence);
  }

  const abruptSentence = briefAbruptClause(abruptTurnCount);
  if (abruptSentence) {
    sentences.push(abruptSentence);
  }

  if (sentences.length === 0) {
    const trimmed = llmNote.trim();
    return trimmed && !isGenericLlmFluencyNote(trimmed) ? trimmed : "Delivery was generally smooth and clear.";
  }

  if (sentences.length === 1) {
    const sentence = sentences[0]!;
    if (sentence.startsWith("Pace was")) {
      return `${sentence.replace(/\.$/, "")}, which held back fluency.`;
    }

    return `${sentence} That held back fluency.`;
  }

  return sentences.join(" ");
}

export function fluencyWithDeliveryAdjustments(
  fluency: ScoreCategory,
  history: ConversationMessage[]
): { category: ScoreCategory; pacingWpm: number | null; pacingRating: PacingRating } {
  const userMessages = history.filter((message) => message.speaker === "user");
  const pacing = assessSessionPacing(userMessages);
  const abruptTurns = detectAbruptUserTurns(history);
  const abruptDeduction = abruptTurnDeduction(abruptTurns);

  let score = fluency.score;
  if (pacing.deduction > 0) {
    score -= pacing.deduction;
  }
  if (abruptDeduction > 0) {
    score -= abruptDeduction;
  }

  let tips = fluency.tips;
  if (abruptDeduction > 0) {
    const abruptTip = abruptTurnFluencyTip(abruptTurns[0]!, history);
    tips = tips.some((tip) => tip.insteadOf === abruptTip.insteadOf)
      ? tips
      : [abruptTip, ...tips].slice(0, 3);
  }

  const note = composeFluencyOverviewNote(fluency.note, pacing, abruptTurns.length);

  return {
    category: {
      ...fluency,
      score: toOneDecimal(Math.max(0, score)),
      note,
      tips
    },
    pacingWpm: pacing.wpm,
    pacingRating: pacing.rating
  };
}

// Backwards-compatible alias used in older tests.
export const fluencyWithPacingAdjustment = fluencyWithDeliveryAdjustments;
