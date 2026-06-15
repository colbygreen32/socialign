import type { Scenario } from "../shared/types";

export function DifficultyChip({ difficulty }: { difficulty: Scenario["difficulty"] }) {
  return <strong className={`difficulty-chip ${difficulty}`}>{difficulty}</strong>;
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
