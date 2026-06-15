import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "../shared/types";
import { DifficultyChip, ScenarioArt } from "./scenario-ui";

export default function HomePage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/scenarios")
      .then((response) => response.json())
      .then((data: Scenario[]) => setScenarios(data))
      .catch(() => {
        setError("Could not load practice scenarios. Check that the API server is running.");
      });
  }, []);

  return (
    <main className="home-shell">
      <section className="home-header">
        <p className="eyebrow">Socialign</p>
        <h1>Choose a practice scenario</h1>
      </section>

      {error ? (
        <p className="create-error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="scenario-grid" aria-label="Scenario selection">
        {scenarios.map((scenario) => (
          <Link className="home-scenario-card" key={scenario.id} to={`/scenarios/${scenario.id}`}>
            <ScenarioArt scenario={scenario} variant="card" />
            <div className="home-scenario-body">
              <div className="home-scenario-card-header">
                <span>{scenario.title}</span>
                <DifficultyChip difficulty={scenario.difficulty} />
              </div>
              <div className="home-scenario-copy">
                <div className="scenario-copy-block">
                  <span>Scenario</span>
                  <p>{scenario.setting}</p>
                </div>
                <div className="scenario-copy-block">
                  <span>Goal</span>
                  <p>{scenario.goal}</p>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
