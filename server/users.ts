import { getDb } from "./db";
import type { User } from "../shared/types";

const collectionName = "users";

export async function listUsers(): Promise<User[]> {
  const db = await getDb();
  return db.collection<User>(collectionName).find().sort({ lastName: 1, firstName: 1 }).toArray();
}

export async function getUserById(id: string): Promise<User | undefined> {
  const db = await getDb();
  const user = await db.collection<User>(collectionName).findOne({ id });
  return user ?? undefined;
}

export async function getUserByIpAddress(ipAddress: string): Promise<User | undefined> {
  const db = await getDb();
  const user = await db.collection<User>(collectionName).findOne({ ipAddress }, { sort: { createdAt: -1 } });
  return user ?? undefined;
}

export async function insertUser(user: User): Promise<User> {
  const db = await getDb();
  await db.collection<User>(collectionName).updateOne({ id: user.id }, { $set: user }, { upsert: true });
  return user;
}

export function createUserId(firstName: string, lastName: string) {
  const slug = `${firstName}-${lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${slug || "user"}-${suffix}`;
}

export function buildUser(input: {
  firstName: string;
  lastName: string;
  ipAddress: string;
  id?: string;
}): User {
  return {
    id: input.id ?? createUserId(input.firstName, input.lastName),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    ipAddress: input.ipAddress.trim(),
    createdAt: new Date().toISOString()
  };
}
