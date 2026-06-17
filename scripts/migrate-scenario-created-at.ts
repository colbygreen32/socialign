import "dotenv/config";
import { MongoClient } from "mongodb";
import { closeDb } from "../apps/server/src/db";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

function toCreatedAtDate(value: unknown, fallback: Date) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return fallback;
}

async function main() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const scenarios = client.db(databaseName).collection("scenarios");
    const documents = await scenarios.find().toArray();

    let updated = 0;
    let alreadyDates = 0;

    for (const document of documents) {
      const fallback = document._id.getTimestamp();
      const nextCreatedAt = toCreatedAtDate(document.createdAt, fallback);

      if (document.createdAt instanceof Date && document.createdAt.getTime() === nextCreatedAt.getTime()) {
        alreadyDates++;
        continue;
      }

      await scenarios.updateOne({ _id: document._id }, { $set: { createdAt: nextCreatedAt } });
      updated++;
    }

    console.log(
      JSON.stringify(
        {
          scenariosTotal: documents.length,
          scenariosUpdated: updated,
          scenariosAlreadyDates: alreadyDates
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
