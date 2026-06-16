import type { Scenario } from "@socialign/shared/types";
import { scoreTier } from "@socialign/shared/score";

export function DifficultyChip({ difficulty }: { difficulty: Scenario["difficulty"] }) {
  return <strong className={`difficulty-chip ${difficulty}`}>{difficulty}</strong>;
}

export function BestScoreRing({ score }: { score?: number | null }) {
  const hasScore = typeof score === "number";
  const normalizedScore = hasScore ? Math.min(10, Math.max(0, score)) : 0;
  const progress = normalizedScore * 10;
  const label = hasScore ? normalizedScore.toFixed(1) : "—";

  return (
    <div
      aria-label={hasScore ? `Best score ${label} out of 10` : "No score yet"}
      className={`best-score-ring best-score-ring--${hasScore ? scoreTier(normalizedScore) : "empty"}${hasScore ? "" : " best-score-ring-empty"}`}
      role="img"
    >
      <svg aria-hidden="true" className="best-score-ring-svg" viewBox="0 0 36 36">
        <circle className="best-score-ring-track" cx="18" cy="18" fill="none" r="16.2" strokeWidth="2.8" />
        <circle
          className="best-score-ring-progress"
          cx="18"
          cy="18"
          fill="none"
          pathLength="100"
          r="16.2"
          strokeDasharray={`${hasScore ? progress : 0} 100`}
          strokeLinecap="round"
          strokeWidth="2.8"
          transform="rotate(-90 18 18)"
        />
      </svg>
      <span className="best-score-ring-label">{label}</span>
    </div>
  );
}

export function ScenarioArt({ scenario, variant }: { scenario: Scenario; variant: "card" | "session" }) {
  const className = `scenario-art scenario-art-${variant}`;

  const media = scenario.imageUrl ? (
    <img alt="" className={className} src={scenario.imageUrl} />
  ) : (
    <div aria-hidden="true" className={`${className} scenario-art-placeholder`}>
      <span className="scenario-art-placeholder-icon">◌</span>
      <span className="scenario-art-placeholder-label">Scenario</span>
    </div>
  );

  if (variant === "session") {
    return <div className="scenario-art-frame">{media}</div>;
  }

  return media;
}
