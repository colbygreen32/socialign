import { ObjectId, type WithId } from "mongodb";
import { getDb } from "./db";
import { isObjectIdString } from "./object-id";
import type { Voice } from "@socialign/shared/types";
import type { SyncedVoiceInput } from "./voice-labels";

const collectionName = "voices";

interface VoiceDocument {
  elevenLabsVoiceId: string;
  name: string;
  gender: Voice["gender"];
  ageRange: Voice["ageRange"];
  accent: Voice["accent"];
  descriptive: Voice["descriptive"];
  category: Voice["category"];
  syncedAt: string;
}

function toVoice(document: WithId<VoiceDocument>): Voice {
  return {
    id: document._id.toHexString(),
    elevenLabsVoiceId: document.elevenLabsVoiceId,
    name: document.name,
    gender: document.gender,
    ageRange: document.ageRange,
    accent: document.accent,
    descriptive: document.descriptive,
    category: document.category,
    syncedAt: document.syncedAt
  };
}

export async function listVoices(): Promise<Voice[]> {
  const db = await getDb();
  const documents = await db.collection<VoiceDocument>(collectionName).find().sort({ name: 1 }).toArray();
  return documents.map(toVoice);
}

export function partitionVoiceRefIds(voiceRefIds: Array<string | ObjectId>) {
  const objectIdRefs: ObjectId[] = [];
  const legacyRefs: string[] = [];
  const seen = new Set<string>();

  for (const ref of voiceRefIds) {
    if (ref instanceof ObjectId) {
      const key = ref.toHexString();
      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      objectIdRefs.push(ref);
      continue;
    }

    const trimmed = ref.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }

    seen.add(trimmed);
    if (isObjectIdString(trimmed)) {
      objectIdRefs.push(new ObjectId(trimmed));
    } else {
      legacyRefs.push(trimmed);
    }
  }

  return { objectIdRefs, legacyRefs };
}

async function resolveUsedVoiceObjectIds(voiceRefIds: string[]): Promise<ObjectId[]> {
  const { objectIdRefs, legacyRefs } = partitionVoiceRefIds(voiceRefIds);
  if (!objectIdRefs.length && !legacyRefs.length) {
    return [];
  }

  const db = await getDb();
  const collection = db.collection<VoiceDocument>(collectionName);
  const usedIds = new Set<string>();

  if (objectIdRefs.length) {
    const documents = await collection.find({ _id: { $in: objectIdRefs } }).toArray();
    for (const document of documents) {
      usedIds.add(document._id.toHexString());
    }
  }

  if (legacyRefs.length) {
    const documents = await collection.find({ elevenLabsVoiceId: { $in: legacyRefs } }).toArray();
    for (const document of documents) {
      usedIds.add(document._id.toHexString());
    }
  }

  return [...usedIds].map((id) => new ObjectId(id));
}

export async function listVoicesExcluding(usedVoiceRefIds: string[]): Promise<Voice[]> {
  const db = await getDb();
  const usedObjectIds = await resolveUsedVoiceObjectIds(usedVoiceRefIds);
  const filter = usedObjectIds.length ? { _id: { $nin: usedObjectIds } } : {};
  const documents = await db.collection<VoiceDocument>(collectionName).find(filter).sort({ name: 1 }).toArray();
  return documents.map(toVoice);
}

export async function getVoiceById(id: string): Promise<Voice | undefined> {
  if (!ObjectId.isValid(id)) {
    return undefined;
  }

  const db = await getDb();
  const document = await db.collection<VoiceDocument>(collectionName).findOne({ _id: new ObjectId(id) });
  return document ? toVoice(document) : undefined;
}

export async function getVoiceByElevenLabsVoiceId(elevenLabsVoiceId: string): Promise<Voice | undefined> {
  const db = await getDb();
  const document = await db.collection<VoiceDocument>(collectionName).findOne({ elevenLabsVoiceId });
  return document ? toVoice(document) : undefined;
}

export async function getElevenLabsVoiceId(voiceRefId: string): Promise<string> {
  const voice = await getVoiceById(voiceRefId);
  if (!voice) {
    throw new Error(`Unknown voice reference: ${voiceRefId}`);
  }

  return voice.elevenLabsVoiceId;
}

export async function upsertVoices(voices: SyncedVoiceInput[]): Promise<number> {
  if (!voices.length) {
    return 0;
  }

  const db = await getDb();
  const collection = db.collection<VoiceDocument>(collectionName);
  let changed = 0;

  for (const voice of voices) {
    const existing = await collection.findOne({ elevenLabsVoiceId: voice.elevenLabsVoiceId });
    if (existing) {
      await collection.updateOne({ _id: existing._id }, { $set: voice });
    } else {
      await collection.insertOne(voice);
    }

    changed++;
  }

  return changed;
}
