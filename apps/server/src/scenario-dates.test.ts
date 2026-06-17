import { describe, expect, it } from "vitest";
import { formatCreatedAt, parseCreatedAt, scenarioCreatedAtForInsert } from "./scenario-dates";

describe("scenario date helpers", () => {
  it("parses ISO strings into Date objects", () => {
    const parsed = parseCreatedAt("2026-01-01T00:00:00.000Z");
    expect(parsed).toBeInstanceOf(Date);
    expect(parsed.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("formats Date values for API responses", () => {
    expect(formatCreatedAt(new Date("2026-01-01T00:00:00.000Z"), new Date(0))).toBe("2026-01-01T00:00:00.000Z");
  });

  it("stores createdAt as Date on insert", () => {
    const createdAt = scenarioCreatedAtForInsert({ createdAt: "2026-06-16T12:00:00.000Z" });
    expect(createdAt).toBeInstanceOf(Date);
    expect(createdAt.toISOString()).toBe("2026-06-16T12:00:00.000Z");
  });
});
