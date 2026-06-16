import { getDb } from "./db";
import type { Conversation, ConversationMessage, FeedbackReport } from "@socialign/shared/types";
import { messageSpeechWpm } from "@socialign/shared/pacing";

const collectionName = "conversations";

export async function getConversationById(id: string): Promise<Conversation | undefined> {
  const db = await getDb();
  const conversation = await db.collection<Conversation>(collectionName).findOne({ id });
  return conversation ?? undefined;
}

export async function listConversationsByUserId(userId: string): Promise<Conversation[]> {
  const db = await getDb();
  return db.collection<Conversation>(collectionName).find({ userId }).sort({ startedAt: -1 }).toArray();
}

export async function getBestCompletedConversationForScenario(
  userId: string,
  scenarioId: string
): Promise<Conversation | undefined> {
  const db = await getDb();
  const conversation = await db.collection<Conversation>(collectionName).findOne(
    { userId, scenarioId, status: "completed", feedback: { $ne: null }, overallScore: { $ne: null } },
    { sort: { overallScore: -1, completedAt: -1 } }
  );

  return conversation ?? undefined;
}

export async function getBestScoresByScenarioForUserId(userId: string): Promise<Record<string, number>> {
  const db = await getDb();
  const results = await db
    .collection<Conversation>(collectionName)
    .aggregate<{ _id: string; bestScore: number }>([
      { $match: { userId, status: "completed", overallScore: { $type: "number" } } },
      { $group: { _id: "$scenarioId", bestScore: { $max: "$overallScore" } } }
    ])
    .toArray();

  const scores: Record<string, number> = {};
  for (const row of results) {
    if (typeof row._id === "string" && typeof row.bestScore === "number") {
      scores[row._id] = row.bestScore;
    }
  }

  return scores;
}

export async function insertConversation(conversation: Conversation): Promise<Conversation> {
  const db = await getDb();
  await db.collection<Conversation>(collectionName).updateOne({ id: conversation.id }, { $set: conversation }, { upsert: true });
  return conversation;
}

export async function updateConversationTranscript(id: string, transcript: ConversationMessage[]): Promise<void> {
  const db = await getDb();
  await db.collection<Conversation>(collectionName).updateOne(
    { id },
    {
      $set: {
        transcript: transcriptForStorage(transcript),
        completedUserTurns: transcript.filter((message) => message.speaker === "user").length
      }
    }
  );
}

export async function completeConversation(
  id: string,
  input: {
    transcript: ConversationMessage[];
    feedback: FeedbackReport;
  }
): Promise<Conversation | undefined> {
  const db = await getDb();
  const completedAt = new Date().toISOString();
  const transcript = transcriptForStorage(input.transcript);

  const result = await db.collection<Conversation>(collectionName).findOneAndUpdate(
    { id },
    {
      $set: {
        status: "completed",
        transcript,
        feedback: input.feedback,
        overallScore: input.feedback.overallScore,
        completedUserTurns: transcript.filter((message) => message.speaker === "user").length,
        completedAt
      }
    },
    { returnDocument: "after" }
  );

  return result ?? undefined;
}

export function createConversationId(scenarioId: string) {
  const slug = scenarioId.slice(0, 24).replace(/[^a-z0-9-]+/gi, "-");
  const suffix = Math.random().toString(36).slice(2, 8);
  return `conv-${slug || "session"}-${suffix}`;
}

export function buildConversation(input: {
  scenarioId: string;
  scenarioTitle: string;
  userId: string;
  transcript?: ConversationMessage[];
  id?: string;
}): Conversation {
  const startedAt = new Date().toISOString();

  return {
    id: input.id ?? createConversationId(input.scenarioId),
    userId: input.userId,
    scenarioId: input.scenarioId,
    scenarioTitle: input.scenarioTitle,
    status: "started",
    transcript: transcriptForStorage(input.transcript ?? []),
    feedback: null,
    overallScore: null,
    completedUserTurns: (input.transcript ?? []).filter((message) => message.speaker === "user").length,
    startedAt,
    completedAt: null
  };
}

export function transcriptForStorage(messages: ConversationMessage[]): ConversationMessage[] {
  return messages.map(({ id, speaker, text, speechActiveMs }) => {
    const stored: ConversationMessage = { id, speaker, text };

    if (typeof speechActiveMs === "number" && speechActiveMs > 0) {
      stored.speechActiveMs = speechActiveMs;
    }

    const speechWpm = messageSpeechWpm({ speaker, text, speechActiveMs });
    if (speechWpm) {
      stored.speechWpm = speechWpm;
    }

    return stored;
  });
}
