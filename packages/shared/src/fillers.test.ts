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

  it("does not flag what kind of or what sort of questions", () => {
    expect(countFillerTerms("And what kind of stuff do you teach in this class?")).toEqual([]);
    expect(countFillerTerms("What sort of dishes will we make today?")).toEqual([]);
    expect(
      countFillerTerms(
        "Yeah, what will we be cooking today? And what kind of stuff do you, is it a variety of things that you…"
      )
    ).toEqual([]);
  });

  it("still flags hedge uses of kind of and sort of", () => {
    expect(countFillerTerms("I kind of think we should start with the basics.")).toEqual(["kind of"]);
    expect(countFillerTerms("It is sort of like a tasting menu.")).toEqual(["sort of"]);
    expect(countFillerTerms("He kind of brought it all together.")).toEqual(["kind of"]);
    expect(countFillerTerms("I have been kind of considering auditioning.")).toEqual(["kind of"]);
  });

  it("flags trailing discourse yeah but not opening yeah", () => {
    expect(countFillerTerms("Yeah, no problem. Please join.")).toEqual([]);
    expect(countFillerTerms("I'm trying to get better at leadership. But yeah.")).toEqual(["yeah"]);
  });

  it("omits verb-like from filler occurrence highlights", () => {
    expect(extractFillerOccurrencesFromText("How long have you been working here and do you like working here?")).toEqual([]);
  });
});
