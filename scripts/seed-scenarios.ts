import "dotenv/config";
import { closeDb } from "../server/db";
import { getVoiceByElevenLabsVoiceId } from "../server/voice-profiles";
import { scenarioSeedData } from "../server/scenario-seed";
import { insertScenario } from "../server/scenarios";
import type { Scenario } from "../shared/types";

async function main() {
  for (const seed of scenarioSeedData) {
    const voice = await getVoiceByElevenLabsVoiceId(seed.elevenLabsVoiceId);
    if (!voice) {
      throw new Error(`Voice ${seed.elevenLabsVoiceId} not found. Run npm run sync:voices first.`);
    }

    const scenario: Scenario = {
      ...seed,
      voiceId: voice.id
    };

    await insertScenario(scenario);
  }

  console.log(`Seeded ${scenarioSeedData.length} scenarios using voice ObjectIds.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
