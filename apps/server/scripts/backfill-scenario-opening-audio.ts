import { hasCachedOpeningAudio, synthesizeAndStoreOpeningAudio } from "../src/opening-audio";
import { insertScenario, listScenarios } from "../src/scenarios";

async function main() {
  const scenarios = await listScenarios();
  const pending = scenarios.filter((scenario) => !hasCachedOpeningAudio(scenario));

  if (pending.length === 0) {
    console.log("All scenarios already have pre-recorded opening audio.");
    return;
  }

  console.log(`Backfilling opening audio for ${pending.length} scenario(s)...`);

  for (const scenario of pending) {
    const openingAudio = await synthesizeAndStoreOpeningAudio(scenario);
    await insertScenario({
      ...scenario,
      openingAudioUrl: openingAudio.openingAudioUrl,
      openingWordTimings: openingAudio.openingWordTimings
    });
    console.log(`- ${scenario.id}`);
  }

  console.log("Done.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
