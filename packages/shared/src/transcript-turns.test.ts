import { describe, expect, it } from "vitest";
import { mapUserTurnIndices, userTurnIndexForMessage } from "./transcript-turns";

describe("transcript turn helpers", () => {
  const history = [
    { id: "opening", speaker: "ai" as const, text: "Hi there." },
    { id: "user-1", speaker: "user" as const, text: "Hello." },
    { id: "ai-1", speaker: "ai" as const, text: "Welcome." },
    { id: "user-2", speaker: "user" as const, text: "Thanks." }
  ];

  it("maps user turn indices by message id", () => {
    expect(mapUserTurnIndices(history)).toEqual(
      new Map([
        ["user-1", 1],
        ["user-2", 2]
      ])
    );
  });

  it("looks up a user turn index for a message", () => {
    expect(userTurnIndexForMessage(history, "user-2")).toBe(2);
    expect(userTurnIndexForMessage(history, "opening")).toBeNull();
  });
});
