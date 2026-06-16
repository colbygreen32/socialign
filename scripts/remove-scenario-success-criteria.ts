import "dotenv/config";
import { MongoClient } from "mongodb";
import { closeDb } from "../apps/server/src/db";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

async function main() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db(databaseName);
    const scenariosCollection = db.collection("scenarios");

    const withField = await scenariosCollection.countDocuments({ successCriteria: { $exists: true } });
    const result = await scenariosCollection.updateMany(
      { successCriteria: { $exists: true } },
      { $unset: { successCriteria: "" } }
    );

    console.log(
      JSON.stringify(
        {
          scenariosWithSuccessCriteria: withField,
          scenariosUpdated: result.modifiedCount,
          scenariosMatched: result.matchedCount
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
