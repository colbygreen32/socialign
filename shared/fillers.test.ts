import { describe, expect, it } from "vitest";
import { countFillerTerms, extractFillerOccurrencesFromText, isLikeFillerUsage } from "./fillers";

describe("context-aware filler detection", () => {
  it("does not flag like when used as a verb", () => {
    expect(countFillerTerms("How long have you been working here and do you like working here?")).toEqual([]);
    expect(countFillerTerms("What do you like most about driving around the city?")).toEqual([]);
    expect(countFillerTerms("I like meeting new people.")).toEqual([]);
  });

  it("still flags discourse-marker like", () => {
    expect(countFillerTerms("Ummm that is like interesting.")).toEqual(["um", "like"]);
    expect(countFillerTerms("I was wondering, like, do you enjoy driving?")).toEqual(["like"]);
    expect(countFillerTerms("Like, I had a quick question.")).toEqual(["like"]);
    expect(countFillerTerms("What draw them to make like not really realistic figures?")).toEqual(["like"]);
  });

  it("does not flag what is it like questions", () => {
    expect(countFillerTerms("What is it like working here?")).toEqual([]);
    expect(isLikeFillerUsage("What is it like working here?", "What is it like".length)).toBe(false);
  });

  it("omits verb-like from filler occurrence highlights", () => {
    expect(
      extractFillerOccurrencesFromText(
        "How long have you been working here and do you like working here?"
      )
    ).toEqual([]);
  });
});
