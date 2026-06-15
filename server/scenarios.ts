import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { objectIdToString, toObjectId } from "./object-id";
import { deleteScenarioImage } from "./s3";
import { scenarioSeedData } from "./scenario-seed";
import type { Scenario } from "../shared/types";

const collectionName = "scenarios";

interface ScenarioDocument extends Omit<Scenario, "voiceId"> {
  voiceId: ObjectId;
}

function toScenario(document: ScenarioDocument & { voiceParams?: unknown }): Scenario {
  const { voiceId, voiceParams: _voiceParams, ...rest } = document;
  return {
    ...rest,
    voiceId: objectIdToString(voiceId)
  };
}

function toScenarioDocument(scenario: Scenario): ScenarioDocument {
  return {
    ...scenario,
    voiceId: toObjectId(scenario.voiceId)
  };
}

export const scenarios: Scenario[] = scenarioSeedData.map((seed) => ({
  ...seed,
  voiceId: "000000000000000000000000"
}));

export async function listScenarios(): Promise<Scenario[]> {
  const db = await getDb();
  const documents = await db.collection<ScenarioDocument>(collectionName).find().sort({ title: 1 }).toArray();
  return documents.map(toScenario);
}

export async function getScenarioById(id: string): Promise<Scenario | undefined> {
  const db = await getDb();
  const scenario = await db.collection<ScenarioDocument>(collectionName).findOne({ id });
  return scenario ? toScenario(scenario) : undefined;
}

export async function insertScenario(scenario: Scenario): Promise<Scenario> {
  const db = await getDb();
  const document = toScenarioDocument(scenario);
  await db.collection<ScenarioDocument>(collectionName).updateOne({ id: document.id }, { $set: document }, { upsert: true });
  return scenario;
}

export async function deleteScenario(id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.collection<ScenarioDocument>(collectionName).deleteOne({ id });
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
