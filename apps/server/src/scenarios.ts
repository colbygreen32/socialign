import { ObjectId, type WithId } from "mongodb";
import { getDb } from "./db";
import { objectIdToString, toObjectId } from "./object-id";
import { deleteScenarioImage, deleteScenarioOpeningAudio } from "./s3";
import { formatCreatedAt, scenarioCreatedAtForInsert } from "./scenario-dates";
import type { Scenario } from "@socialign/shared/types";

const collectionName = "scenarios";

interface ScenarioDocument extends Omit<Scenario, "voiceId" | "createdAt"> {
  voiceId: ObjectId;
  createdAt?: Date;
}

function toScenario(
  document: WithId<ScenarioDocument & { voiceParams?: unknown; successCriteria?: unknown }>
): Scenario {
  const { voiceId, voiceParams: _voiceParams, successCriteria: _successCriteria, _id, createdAt, ...rest } = document;
  return {
    ...rest,
    voiceId: objectIdToString(voiceId),
    createdAt: formatCreatedAt(createdAt, _id.getTimestamp())
  };
}

function toScenarioDocument(scenario: Scenario): Omit<ScenarioDocument, "createdAt"> {
  const { createdAt: _createdAt, ...rest } = scenario;
  return {
    ...rest,
    voiceId: toObjectId(scenario.voiceId)
  };
}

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
  await db.collection<ScenarioDocument>(collectionName).updateOne(
    { id: document.id },
    {
      $set: document,
      $setOnInsert: { createdAt: scenarioCreatedAtForInsert(scenario) }
    },
    { upsert: true }
  );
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
    await deleteScenarioOpeningAudio(id);
  } catch {
    // Scenario record is already removed; image cleanup can be retried separately.
  }

  return true;
}
