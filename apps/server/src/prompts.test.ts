import { describe, expect, it } from "vitest";
import { fillerDeductionFromCount, concisionWithFillerDeduction } from "@socialign/shared/concision";
import { buildRolePlayPrompt, countFillerTerms, detectFillers, extractFillerOccurrences, fallbackFeedback, parseFeedbackJson } from "./prompts";
import { coffeeShopScenario, coworkerScenario, uberScenario } from "./test-fixtures";
import type { ConversationMessage, Scenario } from "@socialign/shared/types";

const scenario = coffeeShopScenario;

describe("prompt helpers", () => {
  it("builds an in-character role play prompt with the latest user transcript", () => {
    const prompt = buildRolePlayPrompt(
      scenario,
      [{ id: "1", speaker: "ai", text: "I do not think I missed anything." }],
      "I want to talk about the last two handoffs.",
      1
    );

    expect(prompt[0].content).toContain(scenario.aiRole);
    expect(prompt[0].content).toContain(scenario.userRole);
    expect(prompt[0].content).toContain("do not switch roles");
    expect(prompt[1].content).toContain("I want to talk about the last two handoffs.");
    expect(prompt[1].content).toContain("Turn 1 of 3");
  });

  it("detects common and elongated filler terms", () => {
    expect(countFillerTerms("Ummm, I kind of think, you know, uuuhhh, hmmm, this was like late.")).toEqual([
      "um",
      "kind of",
      "you know",
      "uh",
      "hm",
      "like"
    ]);
  });

  it("does not count what kind of as a filler", () => {
    expect(
      countFillerTerms(
        "Yeah, what will we be cooking today? And what kind of stuff do you, is it a variety of things that you…"
      )
    ).toEqual([]);
    expect(countFillerTerms("What sort of dishes will we make today?")).toEqual([]);
  });

  it("does not count like when used as a verb", () => {
    expect(
      detectFillers([
        {
          id: "1",
          speaker: "user",
          text: "How long have you been working here and do you like working here?"
        }
      ])
    ).toEqual([]);

    expect(extractFillerOccurrences([
      {
        id: "1",
        speaker: "user",
        text: "How long have you been working here and do you like working here?"
      }
    ])).toEqual([]);
  });

  it("detects fillers from only user messages", () => {
    expect(
      detectFillers([
        { id: "1", speaker: "ai", text: "Um, I drive most weekends." },
        { id: "2", speaker: "user", text: "Ummm that is like interesting." }
      ])
    ).toEqual(["um", "like"]);
  });

  it("extracts filler occurrences with transcript context from user messages", () => {
    expect(
      extractFillerOccurrences([
        { id: "1", speaker: "ai", text: "Um, I drive most weekends." },
        {
          id: "2",
          speaker: "user",
          text: "Ummm that is like interesting because I was wondering what you enjoy most about driving around the city."
        }
      ])
    ).toEqual([
      {
        term: "um",
        before: "",
        filler: "Ummm",
        after: " that is like interesting because I was wondering…"
      },
      {
        term: "like",
        before: "Ummm that is ",
        filler: "like",
        after: " interesting because I was wondering what you enjo…"
      }
    ]);
  });

  it("parses valid feedback JSON", () => {
    const history = sampleHistory();
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 9.0, note: "Goal met.", tips: [] },
          warmth: { score: 8.6, note: "Warm and appropriate.", tips: [{ suggestion: "Add warmth.", example: "Thanks for helping." }] },
          fluency: { score: 9.0, note: "Smooth and clear.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 8.5, note: "Few fillers.", tips: [{ suggestion: "Pause more.", example: "I wanted to ask about the handoff." }] }
        },
        detectedFillers: ["um"],
        wentWell: ["Opened clearly.", "Stayed polite throughout."],
        couldImprove: ["Pause more.", "Ask a question.", "Extra ignored."]
      }),
      history,
      scenario
    );

    expect(feedback.overallScore).toBe(8.8);
    expect(feedback.wentWell).toHaveLength(2);
    expect(feedback.couldImprove).toHaveLength(3);
    expect(feedback.categories.warmth.tips).toHaveLength(1);
  });

  it("removes category tips when the score is a perfect 10", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 9.5,
        categories: {
          goal: {
            score: 10,
            note: "Perfect.",
            tips: [{ suggestion: "Should be removed.", example: "Nope." }]
          },
          warmth: { score: 9.0, note: "Warm.", tips: [] },
          fluency: { score: 9.0, note: "Smooth.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Great job."],
        couldImprove: ["Keep going."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.goal.tips).toEqual([]);
  });

  it("normalizes accidental 100-point scores to one-decimal 10-point scores", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 91,
        categories: {
          goal: { score: 90, note: "Goal met.", tips: [] },
          warmth: { score: 86, note: "Warm.", tips: [] },
          fluency: { score: 92, note: "Smooth and clear.", tips: [] },
          concision: { score: 93, note: "Focused.", tips: [] },
          fillerWords: { score: 84, note: "Few fillers.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.overallScore).toBe(9.1);
    expect(feedback.categories.fillerWords.score).toBe(8.4);
  });

  it("deducts concision slightly based on filler count", () => {
    expect(fillerDeductionFromCount(0)).toBe(0);
    expect(fillerDeductionFromCount(1)).toBe(0.2);
    expect(fillerDeductionFromCount(3)).toBe(0.6);
    expect(fillerDeductionFromCount(10)).toBe(1.2);

    const adjusted = concisionWithFillerDeduction(
      { score: 8.8, note: "Focused responses.", tips: [] },
      {
        score: 7.2,
        note: "Watch for repeated filler terms such as um.",
        tips: [{ suggestion: "Pause briefly.", example: "I wanted to ask about one thing." }]
      },
      [{ term: "um", before: "", filler: "Um", after: " hello" }]
    );

    expect(adjusted.score).toBe(8.6);
    expect(adjusted.note).toContain("Watch for repeated filler terms");
    expect(adjusted.tips).toHaveLength(1);
  });

  it("merges filler word scoring into concision when fillers are present", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 8.8, note: "Mostly complete.", tips: [] },
          warmth: { score: 8.6, note: "Warm.", tips: [] },
          fluency: { score: 8.8, note: "Clear delivery.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: {
            score: 7.2,
            note: "Watch for repeated filler terms such as um.",
            tips: [{ suggestion: "Pause briefly.", example: "I wanted to ask about one thing." }]
          }
        },
        detectedFillers: ["um"],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      [{ id: "1", speaker: "user", text: "Um, I was wondering about the workshop." }],
      scenario
    );

    expect(feedback.categories.fluency.score).toBe(8.8);
    expect(feedback.categories.concision.score).toBe(8.8);
    expect(feedback.categories.concision.note).toContain("Watch for repeated filler terms");
    expect(feedback.categories.concision.tips).toHaveLength(1);
  });

  it("merges deterministic filler detection even when model misses it", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.8,
        categories: {
          goal: { score: 8.8, note: "Mostly complete.", tips: [] },
          warmth: { score: 8.6, note: "Warm.", tips: [] },
          fluency: { score: 8.8, note: "Clear delivery.", tips: [] },
          concision: { score: 9.0, note: "Focused.", tips: [] },
          fillerWords: { score: 9.4, note: "The model missed the filler.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Good energy.", "Clear opener."],
        couldImprove: ["Pause.", "Ask follow-ups.", "Be concise."]
      }),
      [{ id: "1", speaker: "user", text: "Ummm I was wondering, like, do you enjoy driving?" }],
      scenario
    );

    expect(feedback.detectedFillers).toEqual(["um", "like"]);
    expect(feedback.fillerOccurrences).toHaveLength(2);
  });

  it("falls back when feedback JSON is malformed", () => {
    const feedback = parseFeedbackJson("not json", sampleHistory(), scenario);

    expect(feedback.overallScore).toBeGreaterThan(0);
    expect(feedback.categories.fillerWords.note).toContain("um");
  });

  it("uses scenario-specific tips in fallback feedback", () => {
    const feedback = fallbackFeedback(uberScenario, [
      { id: "1", speaker: "user", text: "Um, I was wondering what you like most about driving around the city." },
      { id: "2", speaker: "ai", text: "I like meeting new people." },
      { id: "3", speaker: "user", text: "That sounds fun — do you drive this route often?" }
    ]);
    const allTips = [
      ...feedback.categories.goal.tips,
      ...feedback.categories.warmth.tips,
      ...feedback.categories.fluency.tips,
      ...feedback.categories.concision.tips,
      ...feedback.categories.fillerWords.tips
    ];

    for (const tip of allTips) {
      const combined = `${tip.suggestion} ${tip.example}`.toLowerCase();
      expect(combined).not.toMatch(/dinner|handoff|flag risks|check-in under/);
    }

    expect(feedback.categories.goal.tips[0]?.example ?? feedback.categories.warmth.tips[0]?.example).toBeTruthy();
    expect(feedback.categories.concision.tips[0]?.example).toContain("drive");
  });

  it("rejects vague fluency tips without transcript quotes", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.2,
        categories: {
          goal: { score: 8.0, note: "Fine.", tips: [] },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: {
            score: 7.8,
            note: "Clearer phrasing would help.",
            tips: [
              {
                suggestion: "Use clearer phrasing.",
                example: "I wanted to talk about the missed handoff."
              }
            ]
          },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.fluency.tips[0]?.insteadOf).toContain("missed handoff");
    expect(feedback.categories.fluency.tips[0]?.suggestion).not.toMatch(/^Use clearer phrasing/i);
    expect(feedback.categories.fluency.note).toContain("hard to follow");
  });

  it("keeps specific fluency tips tied to transcript quotes", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.2,
        categories: {
          goal: { score: 8.0, note: "Fine.", tips: [] },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: {
            score: 7.8,
            note: "A few phrases trailed off.",
            tips: [
              {
                suggestion:
                  "Starting with a filler makes the request sound hesitant, so the main point arrives late.",
                insteadOf: "Um, I wanted to talk about the missed handoff.",
                example: "I wanted to talk about the missed handoff."
              }
            ]
          },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.fluency.tips[0]?.insteadOf).toBe("Um, I wanted to talk about the missed handoff.");
    expect(feedback.categories.fluency.tips[0]?.example).toBe("I wanted to talk about the missed handoff.");
  });

  it("replaces vague goal feedback with specific missed criteria", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: {
            score: 7.2,
            note: "Some parts of the scenario goal were addressed, but important pieces were left unfinished or too surface-level.",
            tips: [
              {
                suggestion: "Close the loop on the scenario goal before the conversation ends.",
                example: "Could you help me with one more thing?"
              }
            ]
          },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      [
        { id: "1", speaker: "user", text: "Hi, could I get a medium coffee?" },
        { id: "2", speaker: "ai", text: "Sure, anything else?" },
        { id: "3", speaker: "user", text: "No, that's it." }
      ],
      coffeeShopScenario
    );

    expect(feedback.categories.goal.note).not.toMatch(/some parts of the scenario goal/i);
    expect(feedback.categories.goal.note).toMatch(/question|follow|Ask|barista|small thing/i);
    expect(feedback.categories.goal.tips[0]?.title).toBeTruthy();
    expect(feedback.categories.goal.tips[0]?.suggestion.length).toBeGreaterThan(10);
  });

  it("replaces weak fluency examples like a lone Yeah", () => {
    const quote =
      "Yeah, the deliverable's looking good. One thing, if you have a second, I do have one thing I need you to take a look at that I've been working on.";

    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: { score: 8.0, note: "Fine.", tips: [] },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: {
            score: 7.8,
            note: "A few phrases trailed off.",
            tips: [
              {
                suggestion: "This turn stacks several ideas in one long phrase, so the listener has to work harder to find the key point.",
                insteadOf: quote,
                example: "Yeah."
              }
            ]
          },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      [{ id: "1", speaker: "user", text: quote }],
      scenario
    );

    expect(feedback.categories.fluency.tips[0]?.example).not.toBe("Yeah.");
    expect(feedback.categories.fluency.tips[0]?.example.toLowerCase()).toContain("deliverable");
  });

  it("splits merged coworker goal tips into digestible pieces", () => {
    const coworker = coworkerScenario;

    const quote =
      "Yeah, the deliverable's looking good. One thing, if you have a second, I do have one thing I need you to take a look at that I've been working on.";

    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: {
            score: 7.2,
            note: "Some parts of the scenario goal were addressed, but important pieces were left unfinished or too surface-level.",
            tips: [
              {
                suggestion:
                  "You did not fully cover: States the specific ask clearly. State the specific favor and why it matters, then agree on a next step.",
                example: "Could you take a quick look at the slide deck before 3?"
              }
            ]
          },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      [{ id: "1", speaker: "user", text: quote }],
      coworker!
    );

    expect(feedback.categories.goal.tips.length).toBeGreaterThan(1);
    expect(feedback.categories.goal.tips[0]?.title).toBe("State the specific favor you need");
    expect(feedback.categories.goal.tips[0]?.suggestion).toContain("too vague");
    expect(feedback.categories.goal.tips[0]?.suggestion).not.toContain("You did not fully cover");
  });

  it("rejects goal tips that require a turn after the user's final message", () => {
    const workshopScenario: Scenario = {
      id: "ask-about-a-community-cooking-workshop-u08oc2",
      title: "Ask About a Community Cooking Workshop",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: "2026-01-01T00:00:00.000Z",
      difficulty: "easy",
      userRole: "New attendee",
      aiRole: "Kitchen instructor",
      setting: "Community center kitchen before a weekend cooking workshop.",
      goal: "Greet the instructor politely, introduce yourself clearly, ask one practical class question, listen to the instructions given, and confirm the next step before starting.",
      openingLine: "Hi there—welcome in!"
    };

    const history: ConversationMessage[] = [
      { id: "1", speaker: "ai", text: "Hi there—welcome in!" },
      { id: "2", speaker: "user", text: "Hi, I'm Alex. This is my first class here." },
      { id: "3", speaker: "ai", text: "Great to meet you, Alex. Grab an apron from the shelf." },
      {
        id: "4",
        speaker: "user",
        text: "That sounds great, thank you for the information. I'm ready to get started. Where should I go and when are we starting?"
      },
      {
        id: "5",
        speaker: "ai",
        text: "Head to the prep table with the green cutting boards. We'll start in about five minutes."
      }
    ];

    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: {
            score: 7.2,
            note: "You asked where to go, but did not confirm the next step.",
            tips: [
              {
                title: "Confirm the first step",
                suggestion:
                  "You did ask where to go, but after the instructor answered, you could have confirmed the exact next action so you were fully aligned before starting.",
                insteadOf:
                  "That sounds great, thank you for the information. I'm ready to get started. Where should I go and when are we starting?",
                example:
                  "Got it—I’ll head to the prep table with the green cutting boards and wait for the first instruction."
              }
            ]
          },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Confirm next step."]
      }),
      history,
      workshopScenario
    );

    expect(feedback.categories.goal.tips.some((tip) => /confirm the first step/i.test(tip.title ?? ""))).toBe(false);
  });

  it("rejects misaligned warmth tips about stacked softeners", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: { score: 8.0, note: "Fine.", tips: [] },
          warmth: {
            score: 7.2,
            note: "Tone could be warmer.",
            tips: [
              {
                suggestion: "Avoid stacking multiple softeners when one is enough.",
                insteadOf: "I could use your help looking at it.",
                example: "I'd appreciate a quick look at it."
              }
            ]
          },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      [{ id: "1", speaker: "user", text: "I could use your help looking at it." }],
      coworkerScenario
    );

    expect(feedback.categories.warmth.tips[0]?.suggestion).toContain("This scenario called for");
    expect(feedback.categories.warmth.tips[0]?.suggestion).not.toMatch(/stacking multiple softeners/i);
  });

  it("replaces vague warmth feedback with scenario-specific tone guidance", () => {
    const coworker = coworkerScenario;

    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 7.8,
        categories: {
          goal: { score: 8.0, note: "Fine.", tips: [] },
          warmth: {
            score: 7.2,
            note: "There was some connection, but the tone could better match what this scenario called for.",
            tips: [{ suggestion: "Add warmth.", example: "Thanks for helping." }]
          },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      [{ id: "1", speaker: "user", text: "I need you to look at this metric before 3." }],
      coworker!
    );

    expect(feedback.categories.warmth.note).toContain("This scenario called for");
    expect(feedback.categories.warmth.note).toMatch(/collegial|considerate/i);
    expect(feedback.categories.warmth.tips[0]?.suggestion).toContain("This scenario called for");
  });

  it("preserves transcript comparison quotes on category tips", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.2,
        categories: {
          goal: {
            score: 7.5,
            note: "Incomplete.",
            tips: [
              {
                suggestion: "Confirm details and ask one question.",
                insteadOf: "Yeah, it's green.",
                example: "Green — checking in for two nights under Colby Green."
              }
            ]
          },
          warmth: { score: 8.0, note: "Fine.", tips: [] },
          fluency: { score: 8.0, note: "Clear.", tips: [] },
          concision: { score: 8.0, note: "Brief.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] }
        },
        detectedFillers: [],
        wentWell: ["Polite opener."],
        couldImprove: ["Add detail."]
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.categories.goal.tips[0]?.insteadOf).toBe("Yeah, it's green.");
  });

  it("accepts feedback JSON when wentWell and couldImprove are nested under categories", () => {
    const feedback = parseFeedbackJson(
      JSON.stringify({
        overallScore: 8.4,
        categories: {
          goal: { score: 8.0, note: "Mostly complete.", tips: [] },
          warmth: { score: 8.2, note: "Warm tone.", tips: [] },
          fluency: { score: 8.1, note: "Clear delivery.", tips: [] },
          concision: { score: 8.5, note: "Focused.", tips: [] },
          fillerWords: { score: 9.0, note: "Clean.", tips: [] },
          wentWell: ["Opened naturally.", "Stayed engaged."],
          couldImprove: ["Add detail.", "Ask a follow-up."]
        },
        detectedFillers: []
      }),
      sampleHistory(),
      scenario
    );

    expect(feedback.overallScore).toBe(8.4);
    expect(feedback.wentWell).toEqual(["Opened naturally.", "Stayed engaged."]);
    expect(feedback.couldImprove).toEqual(["Add detail.", "Ask a follow-up."]);
    expect(feedback.categories.warmth.score).toBe(8.2);
  });

  it("creates a usable fallback feedback report", () => {
    const feedback = fallbackFeedback(scenario, sampleHistory());

    expect(feedback.wentWell).toHaveLength(2);
    expect(feedback.couldImprove).toHaveLength(2);
    expect(feedback.categories.goal.tips.length).toBeGreaterThan(0);
    expect(feedback.categories.fluency.tips[0]?.insteadOf).toContain("missed handoff");
    expect(feedback.categories.fluency.tips[0]?.example).toBeTruthy();
  });
});

function sampleHistory(): ConversationMessage[] {
  return [
    { id: "1", speaker: "user", text: "Um, I wanted to talk about the missed handoff." },
    { id: "2", speaker: "ai", text: "I had a lot going on." },
    { id: "3", speaker: "user", text: "I get that, and I need risks flagged earlier." }
  ];
}
