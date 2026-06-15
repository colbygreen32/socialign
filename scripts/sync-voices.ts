import "dotenv/config";
import { closeDb } from "../server/db";
import { syncVoicesFromElevenLabs } from "../server/elevenlabs-sync";

async function main() {
  const voices = await syncVoicesFromElevenLabs();
  console.log(`Synced ${voices.length} voices to ${process.env.MONGODB_DB ?? "socialign"}.voices`);
  console.log(JSON.stringify(voices.map((voice) => ({ id: voice.id, elevenLabsVoiceId: voice.elevenLabsVoiceId, name: voice.name, accent: voice.accent })), null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
