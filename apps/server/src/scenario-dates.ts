import type { Scenario } from "@socialign/shared/types";

export function parseCreatedAt(value: string | Date | undefined, fallback = new Date()) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return fallback;
}

export function formatCreatedAt(value: string | Date | undefined, fallback: Date) {
  return parseCreatedAt(value, fallback).toISOString();
}

export function scenarioCreatedAtForInsert(scenario: Pick<Scenario, "createdAt">) {
  return parseCreatedAt(scenario.createdAt);
}
