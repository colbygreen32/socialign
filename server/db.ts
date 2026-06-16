import { MongoClient, type Db } from "mongodb";

const defaultUri = "mongodb://127.0.0.1:27017";
const databaseName = process.env.MONGODB_DB ?? "socialign";

let client: MongoClient | undefined;
let database: Db | undefined;

export function getMongoUri() {
  return process.env.MONGODB_URI ?? defaultUri;
}

export async function getDb(): Promise<Db> {
  if (database) {
    return database;
  }

  client = new MongoClient(getMongoUri(), {
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000
  });
  await client.connect();
  database = client.db(databaseName);
  return database;
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = undefined;
    database = undefined;
  }
}
