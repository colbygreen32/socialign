import "dotenv/config";
import { MongoClient } from "mongodb";
import { scenarioSeedData } from "../server/scenario-seed";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

const client = new MongoClient(uri);

try {
  await client.connect();
  const collection = client.db(databaseName).collection("scenarios");

  for (const scenario of scenarioSeedData) {
    await collection.updateOne({ id: scenario.id }, { $set: scenario }, { upsert: true });
  }

  const count = await collection.countDocuments();
  console.log(`Seeded ${scenarioSeedData.length} scenarios into ${databaseName}.scenarios (${count} total documents).`);
} finally {
  await client.close();
}
