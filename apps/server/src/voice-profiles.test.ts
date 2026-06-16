import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { objectIdToString, readObjectIdRef } from "./object-id";
import { partitionVoiceRefIds } from "./voice-profiles";

describe("object id helpers", () => {
  it("reads object id refs from strings and bson values", () => {
    const mongoId = "674f5c8e3b2a1c9d8e4f5a6b";
    const objectId = new ObjectId(mongoId);

    expect(readObjectIdRef(mongoId)?.toHexString()).toBe(mongoId);
    expect(readObjectIdRef(objectId)?.toHexString()).toBe(mongoId);
    expect(readObjectIdRef("21m00Tcm4TlvDq8ikWAM")).toBeUndefined();
  });

  it("serializes bson object ids to hex strings", () => {
    const mongoId = "674f5c8e3b2a1c9d8e4f5a6b";
    expect(objectIdToString(new ObjectId(mongoId))).toBe(mongoId);
    expect(objectIdToString(mongoId)).toBe(mongoId);
  });
});

describe("partitionVoiceRefIds", () => {
  it("separates mongo object ids from legacy elevenlabs ids", () => {
    const mongoId = "674f5c8e3b2a1c9d8e4f5a6b";
    const elevenLabsId = "21m00Tcm4TlvDq8ikWAM";
    const { objectIdRefs, legacyRefs } = partitionVoiceRefIds([mongoId, elevenLabsId]);

    expect(objectIdRefs).toEqual([new ObjectId(mongoId)]);
    expect(legacyRefs).toEqual([elevenLabsId]);
  });

  it("accepts bson object ids directly", () => {
    const mongoId = new ObjectId("674f5c8e3b2a1c9d8e4f5a6b");
    const { objectIdRefs, legacyRefs } = partitionVoiceRefIds([mongoId]);

    expect(objectIdRefs).toEqual([mongoId]);
    expect(legacyRefs).toEqual([]);
  });

  it("deduplicates repeated refs", () => {
    const mongoId = "674f5c8e3b2a1c9d8e4f5a6b";
    const { objectIdRefs, legacyRefs } = partitionVoiceRefIds([mongoId, mongoId, "  ", mongoId]);

    expect(objectIdRefs).toEqual([new ObjectId(mongoId)]);
    expect(legacyRefs).toEqual([]);
  });
});
