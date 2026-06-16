import type { FillerOccurrence, ScoreCategory } from "./types";

export const FILLER_DEDUCTION_PER_OCCURRENCE = 0.2;
export const FILLER_DEDUCTION_CAP = 1.2;

function toOneDecimal(score: number) {
  return Math.round(score * 10) / 10;
}

export function fillerDeductionFromCount(fillerCount: number) {
  if (fillerCount <= 0) {
    return 0;
  }

  return Math.round(Math.min(FILLER_DEDUCTION_CAP, fillerCount * FILLER_DEDUCTION_PER_OCCURRENCE) * 10) / 10;
}

export function concisionWithFillerDeduction(
  concision: ScoreCategory,
  fillerWords: ScoreCategory,
  fillerOccurrences: FillerOccurrence[]
): ScoreCategory {
  if (fillerOccurrences.length === 0) {
    return concision;
  }

  const deduction = fillerDeductionFromCount(fillerOccurrences.length);
  const tips = [...concision.tips];

  for (const tip of fillerWords.tips) {
    if (!tips.some((existing) => existing.suggestion === tip.suggestion && existing.example === tip.example)) {
      tips.push(tip);
    }
  }

  return {
    score: toOneDecimal(Math.max(0, concision.score - deduction)),
    note:
      fillerWords.note && fillerWords.note !== concision.note
        ? `${concision.note} ${fillerWords.note}`.trim()
        : concision.note,
    tips
  };
}
