import { useState } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "../shared/types";

type GenerateState = "idle" | "generating" | "complete" | "error";

const difficultyOptions: Array<{ value: Scenario["difficulty"] | ""; label: string }> = [
  { value: "", label: "Let AI choose" },
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" }
];

export default function CreateScenarioPage() {
  const [difficulty, setDifficulty] = useState<Scenario["difficulty"] | "">("");
  const [state, setState] = useState<GenerateState>("idle");
  const [error, setError] = useState("");
  const [scenario, setScenario] = useState<Scenario | null>(null);

  async function handleGenerate() {
    setState("generating");
    setError("");
    setScenario(null);

    try {
      const response = await fetch("/api/scenarios/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          difficulty: difficulty || undefined
        })
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      setScenario((await response.json()) as Scenario);
      setState("complete");
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Could not generate a scenario.");
      setState("error");
    }
  }

  return (
    <main className="create-shell">
      <section className="create-intro">
        <p className="eyebrow">Socialign</p>
        <h1>Create a new scenario</h1>
        <p className="create-lead">
          Generate a fresh practice situation with a unique character, setting, and portrait. The AI reviews existing
          scenarios so it does not repeat the same social context.
        </p>

        <section className="create-panel">
        <label className="create-field">
          <span>Difficulty</span>
          <select
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as Scenario["difficulty"] | "")}
            disabled={state === "generating"}
          >
            {difficultyOptions.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="create-actions">
          <button className="primary-action" type="button" onClick={handleGenerate} disabled={state === "generating"}>
            {state === "generating" ? "Generating scenario..." : "Generate scenario"}
          </button>
          <Link className="primary-action secondary" to="/">
            Back to practice
          </Link>
        </div>

        {state === "generating" ? (
          <div className="create-status" role="status" aria-live="polite">
            <span className="spinner session-loading-spinner" aria-hidden="true" />
            <div>
              <strong>Building your scenario</strong>
              <p>Writing the situation, choosing a matching voice, and generating a portrait in the same 9:19.5 format as the other scenarios.</p>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="create-error" role="alert">
            <p>{error}</p>
          </div>
        ) : null}
        </section>
      </section>

      {scenario ? (
        <section className="create-preview" aria-label="Generated scenario preview">
          <div className="create-preview-art">
            <img alt="" className="create-preview-art-image" src={scenario.imageUrl} />
          </div>
          <div className="create-preview-body">
            <div className="create-preview-heading">
              <h2>{scenario.title}</h2>
              <span className={`difficulty-chip ${scenario.difficulty}`}>{scenario.difficulty}</span>
            </div>
            <div className="scenario-copy-block">
              <span>You are</span>
              <p>{scenario.userRole}</p>
            </div>
            <div className="scenario-copy-block">
              <span>Talking to</span>
              <p>{scenario.aiRole}</p>
            </div>
            <div className="scenario-copy-block">
              <span>Scenario</span>
              <p>{scenario.setting}</p>
            </div>
            <div className="scenario-copy-block">
              <span>Goal</span>
              <p>{scenario.goal}</p>
            </div>
            <div className="scenario-copy-block">
              <span>Opening line</span>
              <p>{scenario.openingLine}</p>
            </div>
            <div className="create-actions">
              <Link className="primary-action" to={`/scenarios/${scenario.id}`}>
                Practice this scenario
              </Link>
              <button className="primary-action secondary" type="button" onClick={handleGenerate}>
                Generate another
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}

async function readApiError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "The server returned an error.";
  } catch {
    return "The server returned an error.";
  }
}
