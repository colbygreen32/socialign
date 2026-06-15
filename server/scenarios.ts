import { getDb } from "./db";
import { deleteScenarioImage } from "./s3";
import { scenarioSeedData } from "./scenario-seed";
import type { Scenario } from "../shared/types";

const collectionName = "scenarios";

export { scenarioSeedData as scenarios };

export async function listScenarios(): Promise<Scenario[]> {
  const db = await getDb();
  return db.collection<Scenario>(collectionName).find().sort({ title: 1 }).toArray();
}

export async function getScenarioById(id: string): Promise<Scenario | undefined> {
  const db = await getDb();
  const scenario = await db.collection<Scenario>(collectionName).findOne({ id });
  return scenario ?? undefined;
}

export async function insertScenario(scenario: Scenario): Promise<Scenario> {
  const db = await getDb();
  await db.collection<Scenario>(collectionName).updateOne({ id: scenario.id }, { $set: scenario }, { upsert: true });
  return scenario;
}

export async function deleteScenario(id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.collection<Scenario>(collectionName).deleteOne({ id });
  if (result.deletedCount === 0) {
    return false;
  }

  try {
    await deleteScenarioImage(id);
  } catch {
    // Scenario record is already removed; image cleanup can be retried separately.
  }

  return true;
}
