export type ScoreTier = "good" | "fair" | "low";

export function scoreTier(score: number): ScoreTier {
  if (score >= 7.5) {
    return "good";
  }

  if (score >= 5) {
    return "fair";
  }

  return "low";
}
