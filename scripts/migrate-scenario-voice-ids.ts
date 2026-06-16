import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";
import { closeDb } from "../apps/server/src/db";
import { readObjectIdRef } from "../apps/server/src/object-id";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

async function main() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db(databaseName);
    const voicesCollection = db.collection("voices");
    const scenariosCollection = db.collection("scenarios");

    const voiceDocs = await voicesCollection.find().toArray();
    const byElevenLabsId = new Map<string, ObjectId>();

    for (const document of voiceDocs) {
      const legacyId = typeof document.id === "string" ? document.id : undefined;
      const elevenLabsVoiceId =
        typeof document.elevenLabsVoiceId === "string" ? document.elevenLabsVoiceId : legacyId;

      if (!elevenLabsVoiceId) {
        continue;
      }

      const update: Record<string, unknown> = {
        elevenLabsVoiceId,
        name: document.name,
        gender: document.gender ?? null,
        ageRange: document.ageRange ?? null,
        accent: document.accent ?? null,
        descriptive: document.descriptive ?? null,
        category: document.category ?? null,
        syncedAt: document.syncedAt ?? new Date().toISOString()
      };

      if (legacyId && legacyId === elevenLabsVoiceId) {
        await voicesCollection.updateOne({ _id: document._id }, { $set: update, $unset: { id: "" } });
      } else if (!document.elevenLabsVoiceId) {
        await voicesCollection.updateOne({ _id: document._id }, { $set: update });
      }

      byElevenLabsId.set(elevenLabsVoiceId, document._id);
    }

    const scenarios = await scenariosCollection.find().toArray();
    let updatedScenarios = 0;
    let skippedScenarios = 0;
    let convertedStringObjectIds = 0;
    let missingVoices = 0;

    for (const scenario of scenarios) {
      const currentVoiceId = scenario.voiceId;
      const existingObjectId = readObjectIdRef(currentVoiceId);

      if (existingObjectId) {
        const linkedVoice = await voicesCollection.findOne({ _id: existingObjectId });
        if (linkedVoice) {
          if (typeof currentVoiceId === "string") {
            await scenariosCollection.updateOne({ _id: scenario._id }, { $set: { voiceId: existingObjectId } });
            convertedStringObjectIds++;
          } else {
            skippedScenarios++;
          }
          continue;
        }
      }

      const legacyVoiceId = typeof currentVoiceId === "string" ? currentVoiceId : "";
      if (!legacyVoiceId) {
        missingVoices++;
        continue;
      }

      const mongoVoiceId = byElevenLabsId.get(legacyVoiceId);
      if (!mongoVoiceId) {
        console.warn(`No voice found for scenario ${scenario.id} with voiceId ${legacyVoiceId}`);
        missingVoices++;
        continue;
      }

      await scenariosCollection.updateOne({ _id: scenario._id }, { $set: { voiceId: mongoVoiceId } });
      updatedScenarios++;
    }

    console.log(
      JSON.stringify(
        {
          voicesIndexed: byElevenLabsId.size,
          scenariosUpdated: updatedScenarios,
          scenariosAlreadyMigrated: skippedScenarios,
          scenariosConvertedToObjectId: convertedStringObjectIds,
          scenariosMissingVoice: missingVoices,
          scenariosVoiceParamsRemoved: (
            await scenariosCollection.updateMany({ voiceParams: { $exists: true } }, { $unset: { voiceParams: "" } })
          ).modifiedCount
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
