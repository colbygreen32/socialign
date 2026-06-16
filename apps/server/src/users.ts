import { getDb } from "./db";
import type { AuthClaims } from "./auth";
import type { User } from "@socialign/shared/types";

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

export async function getUserByCognitoSub(cognitoSub: string): Promise<User | undefined> {
  const db = await getDb();
  const user = await db.collection<User>(collectionName).findOne({ cognitoSub });
  return user ?? undefined;
}

export async function insertUser(user: User): Promise<User> {
  const db = await getDb();
  await db.collection<User>(collectionName).updateOne({ cognitoSub: user.cognitoSub }, { $set: user }, { upsert: true });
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

export async function getOrCreateUserFromAuth(auth: AuthClaims): Promise<User> {
  const existing = await getUserByCognitoSub(auth.sub);
  if (existing) {
    return existing;
  }

  const user: User = {
    id: createUserId(auth.givenName || "user", auth.familyName || "account"),
    cognitoSub: auth.sub,
    email: auth.email,
    firstName: auth.givenName || "User",
    lastName: auth.familyName || "",
    createdAt: new Date().toISOString()
  };

  await insertUser(user);
  return user;
}
