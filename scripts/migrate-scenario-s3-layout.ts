import "dotenv/config";
import { MongoClient } from "mongodb";
import { closeDb } from "../apps/server/src/db";
import {
  legacyScenarioImageKey,
  legacyScenarioOpeningAudioKey,
  moveScenarioObject,
  scenarioImageKey,
  scenarioImageUrl,
  scenarioOpeningAudioKey,
  scenarioOpeningAudioUrl
} from "../apps/server/src/s3";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

async function main() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const scenarios = client.db(databaseName).collection("scenarios");
    const documents = await scenarios.find().toArray();

    let imagesMoved = 0;
    let imagesCopied = 0;
    let audioMoved = 0;
    let audioCopied = 0;
    let scenariosUpdated = 0;

    for (const document of documents) {
      if (typeof document.id !== "string") {
        continue;
      }

      const scenarioId = document.id;
      const imageDestination = scenarioImageKey(scenarioId);
      const audioDestination = scenarioOpeningAudioKey(scenarioId);

      const imageResult = await moveScenarioObject(legacyScenarioImageKey(scenarioId), imageDestination);
      if (imageResult === "moved") {
        imagesMoved++;
      } else if (imageResult === "copied") {
        imagesCopied++;
      }

      const audioResult = await moveScenarioObject(legacyScenarioOpeningAudioKey(scenarioId), audioDestination);
      if (audioResult === "moved") {
        audioMoved++;
      } else if (audioResult === "copied") {
        audioCopied++;
      }

      const nextImageUrl = scenarioImageUrl(scenarioId);
      const nextOpeningAudioUrl =
        typeof document.openingAudioUrl === "string" && document.openingAudioUrl.trim()
          ? scenarioOpeningAudioUrl(scenarioId)
          : document.openingAudioUrl;

      const update: Record<string, unknown> = { imageUrl: nextImageUrl };
      if (nextOpeningAudioUrl) {
        update.openingAudioUrl = nextOpeningAudioUrl;
      }

      if (document.imageUrl !== nextImageUrl || document.openingAudioUrl !== nextOpeningAudioUrl) {
        await scenarios.updateOne({ _id: document._id }, { $set: update });
        scenariosUpdated++;
      }
    }

    console.log(
      JSON.stringify(
        {
          scenariosTotal: documents.length,
          imagesMoved,
          imagesCopied,
          audioMoved,
          audioCopied,
          scenariosUpdated
        },
        null,
        2
      )
    );
  } finally {
    await client.close();
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
