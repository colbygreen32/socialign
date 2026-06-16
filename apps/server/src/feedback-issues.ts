import { getDb } from "./db";
import type { FeedbackCategoryKey, FeedbackIssue, FeedbackIssueTarget } from "@socialign/shared/types";

const collectionName = "feedbackIssues";
const categoryKeys: FeedbackCategoryKey[] = ["goal", "warmth", "fluency", "concision", "fillerWords"];

export function createFeedbackIssueId() {
  return `fissue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function insertFeedbackIssue(issue: FeedbackIssue): Promise<FeedbackIssue> {
  const db = await getDb();
  await db.collection<FeedbackIssue>(collectionName).insertOne(issue);
  return issue;
}

export async function markFeedbackIssuesAddressed(ids: string[]) {
  if (ids.length === 0) {
    return 0;
  }

  const db = await getDb();
  const result = await db.collection<FeedbackIssue>(collectionName).updateMany(
    { id: { $in: ids }, addressed: false },
    { $set: { addressed: true, addressedAt: new Date().toISOString() } }
  );

  return result.modifiedCount;
}

export async function markAllUnaddressedFeedbackIssuesAddressed() {
  const db = await getDb();
  const result = await db.collection<FeedbackIssue>(collectionName).updateMany(
    { addressed: false },
    { $set: { addressed: true, addressedAt: new Date().toISOString() } }
  );

  return result.modifiedCount;
}

export function parseFeedbackIssueTarget(value: unknown): FeedbackIssueTarget {
  if (!value || typeof value !== "object") {
    throw new Error("Target must be an object.");
  }

  const target = value as {
    type?: unknown;
    category?: unknown;
    tipIndex?: unknown;
    turnIndex?: unknown;
    messageId?: unknown;
  };

  if (target.type === "wentWell") {
    return { type: "wentWell" };
  }

  if (target.type === "couldImprove") {
    return { type: "couldImprove" };
  }

  if (target.type === "transcript") {
    return { type: "transcript" };
  }

  if (target.type === "transcriptTurn") {
    if (typeof target.turnIndex !== "number" || !Number.isInteger(target.turnIndex) || target.turnIndex < 1) {
      throw new Error("Turn index must be a positive integer.");
    }

    const messageId = typeof target.messageId === "string" ? target.messageId.trim() : "";
    if (!messageId) {
      throw new Error("Message id is required.");
    }

    return { type: "transcriptTurn", turnIndex: target.turnIndex, messageId };
  }

  const category = parseFeedbackCategoryKey(target.category);

  if (target.type === "category") {
    return { type: "category", category };
  }

  if (target.type === "tip") {
    if (typeof target.tipIndex !== "number" || !Number.isInteger(target.tipIndex) || target.tipIndex < 0) {
      throw new Error("Tip index must be a non-negative integer.");
    }

    return { type: "tip", category, tipIndex: target.tipIndex };
  }

  throw new Error("Target type must be category, tip, wentWell, couldImprove, transcript, or transcriptTurn.");
}

function parseFeedbackCategoryKey(value: unknown): FeedbackCategoryKey {
  if (typeof value !== "string" || !categoryKeys.includes(value as FeedbackCategoryKey)) {
    throw new Error("Unknown feedback category.");
  }

  return value as FeedbackCategoryKey;
}
