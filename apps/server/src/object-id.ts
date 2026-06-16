import { ObjectId } from "mongodb";

export function isObjectIdString(value: string) {
  return ObjectId.isValid(value) && value.length === 24;
}

export function toObjectId(value: string | ObjectId): ObjectId {
  return value instanceof ObjectId ? value : new ObjectId(value);
}

export function objectIdToString(value: string | ObjectId): string {
  return value instanceof ObjectId ? value.toHexString() : value;
}

export function readObjectIdRef(value: unknown): ObjectId | undefined {
  if (value instanceof ObjectId) {
    return value;
  }

  if (typeof value === "string" && isObjectIdString(value)) {
    return new ObjectId(value);
  }

  return undefined;
}
