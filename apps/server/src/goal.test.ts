import { describe, expect, it } from "vitest";
import type { Scenario } from "@socialign/shared/types";
import {
  buildGoalTipsFromMissed,
  explainMissedOutcome,
  inferMissedGoalOutcomes,
  isOverlySpecificBeginnerGoalTip,
  isUnfairFinalTurnGoalTip,
  isWarmthCriterion,
  shouldRebuildGoalTips
} from "@socialign/shared/goal";

const testCreatedAt = "2026-01-01T00:00:00.000Z";

const pharmacyScenario: Scenario = {
  id: "pharmacy-medication-help",
  title: "Pharmacy Medication Help",
  voiceId: "voice",
  ttsModelId: "model",
  createdAt: testCreatedAt,
  difficulty: "medium",
  imageUrl: "https://example.com/pharmacy.png",
  userRole: "Customer",
  aiRole: "Pharmacist",
  setting: "Busy pharmacy counter",
  goal: "Explain that you need help with a medication issue, ask whether there is a substitute or next step, and confirm what information they need from you.",
  openingLine: "Hi there — picking up or need help with a prescription?"
};

const coworkerScenario: Scenario = {
  id: "coworker-favor",
  title: "Ask a Coworker for Help",
  voiceId: "voice",
  ttsModelId: "model",
  createdAt: testCreatedAt,
  difficulty: "hard",
  imageUrl: "https://example.com/coworker.png",
  userRole: "Teammate",
  aiRole: "Coworker",
  setting: "Office kitchen before afternoon meetings",
  goal: "Open naturally, state the specific favor you need, explain why it matters, respond to their questions or constraints, and agree on how or when they can help.",
  openingLine: "Oh hey — grabbing a coffee before the afternoon meetings?"
};

describe("goal tip structure", () => {
  it("splits coworker misses into titled tips with transcript-aware explanations", () => {
    const history = [
      {
        id: "1",
        speaker: "user" as const,
        text: "Yeah, I have one thing I need you to take a look at that I've been working on."
      }
    ];
    const tips = buildGoalTipsFromMissed(
      ["state the specific favor you need", "agree on how or when they can help"],
      coworkerScenario,
      history
    );

    expect(tips[0]?.title).toBe("State the specific favor you need");
    expect(tips[0]?.suggestion).toContain("too vague");
    expect(tips[1]?.title).toBe("Agree on how or when they can help");
  });

  it("rebuilds merged goal tips", () => {
    expect(
      shouldRebuildGoalTips([
        {
          suggestion:
            "You did not fully cover: States the specific ask clearly. State the specific favor and why it matters, then agree on a next step.",
          example: "Could you help?"
        }
      ])
    ).toBe(true);
  });

  it("keeps structured tips with insteadOf quotes", () => {
    expect(
      shouldRebuildGoalTips([
        {
          suggestion: "Confirm details and ask one question.",
          insteadOf: "Yeah, it's green.",
          example: "Green — checking in for two nights under Colby Green."
        }
      ])
    ).toBe(false);
  });

  it("explains missed outcomes from goal wording", () => {
    expect(
      explainMissedOutcome("state the specific favor you need", [
        { id: "1", speaker: "user", text: "I have one thing I need you to look at." }
      ], coworkerScenario)
    ).toContain("too vague");
  });

  it("explains each pharmacy miss on its own instead of repeating the full goal", () => {
    const history = [
      { id: "1", speaker: "user" as const, text: "Hi, I'm having trouble with my prescription and wanted to ask about it." }
    ];
    const tips = buildGoalTipsFromMissed(
      [
        "explain that you need help with a medication issue",
        "ask whether there is a substitute or next step"
      ],
      pharmacyScenario,
      history
    );

    expect(tips).toHaveLength(2);
    expect(tips.some((tip) => tip.title?.toLowerCase().includes("thank"))).toBe(false);
    expect(tips[0]?.suggestion).toContain("medication issue");
    expect(tips[1]?.suggestion).toContain("substitute");
    expect(tips[0]?.suggestion).not.toContain(pharmacyScenario.goal);
    expect(tips[1]?.suggestion).not.toContain(pharmacyScenario.goal);
  });

  it("treats gratitude and polite closings as warmth, not goal criteria", () => {
    expect(isWarmthCriterion("Thank them politely before ending the chat")).toBe(true);
    expect(isWarmthCriterion("Ask one friendly question")).toBe(false);
  });

  it("infers misses from goal outcomes only, not hidden checklist items", () => {
    const uberScenario: Scenario = {
      id: "uber-small-talk",
      title: "Uber Small Talk",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: testCreatedAt,
      difficulty: "medium",
      imageUrl: "https://example.com/uber.png",
      userRole: "Passenger",
      aiRole: "Uber driver",
      setting: "You're in the back seat of an Uber heading across town.",
      goal: "Start a natural conversation and find out something specific about the driver's life, interests, or day.",
      openingLine: "Hey, how's your day going so far?"
    };

    const missed = inferMissedGoalOutcomes(uberScenario, [
      { id: "1", speaker: "user", text: "Hey, how's the traffic been today?" }
    ]);

    expect(missed.some((outcome) => /share/i.test(outcome))).toBe(false);
  });

  it("uses conference-specific share examples instead of rideshare lines", () => {
    const conferenceScenario: Scenario = {
      id: "conference-networking",
      title: "Conference Networking",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: testCreatedAt,
      difficulty: "hard",
      imageUrl: "https://example.com/conference.png",
      userRole: "Conference attendee",
      aiRole: "Fellow attendee",
      setting: "You're at a networking event for tech companies.",
      goal: "Introduce yourself clearly, share what brought you to the event, and leave with one natural reason to stay in touch.",
      openingLine: "Mind if I join you?"
    };

    const tips = buildGoalTipsFromMissed(
      ["share what brought you to the event"],
      conferenceScenario,
      [{ id: "1", speaker: "user", text: "Mind if I join you? That session was interesting." }]
    );

    expect(tips[0]?.title).toMatch(/share what brought you/i);
    expect(tips[0]?.suggestion).toContain("what brought you there");
    expect(tips[0]?.example).not.toMatch(/rides|uber|driver/i);
    expect(tips[0]?.example).toMatch(/event|handoff|team/i);
  });

  it("does not flag alteration or price outcomes when the user already stated them", () => {
    const tailorScenario: Scenario = {
      id: "ask-a-tailor-for-a-quick-alteration",
      title: "Ask a Tailor for a Quick Alteration",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: testCreatedAt,
      difficulty: "medium",
      imageUrl: "https://example.com/tailor.png",
      userRole: "Customer",
      aiRole: "Tailor",
      setting: "Busy market alteration shop",
      goal: "State the alteration you need, give a clear timeline or event date, answer one fit or sizing question, confirm the price or estimate, and leave with a next step agreed.",
      openingLine: "Hello there—what can I help you with today?"
    };

    const history = [
      {
        id: "1",
        speaker: "user" as const,
        text: "Hi, I have these pants here that I need altered. I have an event coming up with my company, and I would like to get these more fitted to my ankles if possible."
      },
      { id: "2", speaker: "user" as const, text: "Mostly just want them fitted at the ankles." },
      {
        id: "3",
        speaker: "user" as const,
        text: "The company event is next week, and I just want it at the ankles. Do you have a price estimate for this?"
      }
    ];

    const missed = inferMissedGoalOutcomes(tailorScenario, history);
    expect(missed).not.toContain("State the alteration you need");
    expect(missed).not.toContain("confirm the price or estimate");
    expect(missed.some((outcome) => /next step/i.test(outcome))).toBe(true);

    const tips = buildGoalTipsFromMissed(missed, tailorScenario, history);
    expect(tips[0]?.example).toMatch(/pin the fit/i);
  });

  it("does not penalize confirmation outcomes when the last user turn asked where and when to start", () => {
    const workshopScenario: Scenario = {
      id: "ask-about-a-community-cooking-workshop-u08oc2",
      title: "Ask About a Community Cooking Workshop",
      voiceId: "voice",
      ttsModelId: "model",
      createdAt: testCreatedAt,
      difficulty: "easy",
      userRole: "New attendee",
      aiRole: "Kitchen instructor",
      setting: "Community center kitchen before a weekend cooking workshop.",
      goal: "Greet the instructor politely, introduce yourself clearly, ask one practical class question, listen to the instructions given, and confirm the next step before starting.",
      openingLine: "Hi there—welcome in!"
    };

    const history = [
      { id: "1", speaker: "ai" as const, text: "Hi there—welcome in!" },
      { id: "2", speaker: "user" as const, text: "Hi, I'm Alex. This is my first class here." },
      { id: "3", speaker: "ai" as const, text: "Great to meet you, Alex. Grab an apron from the shelf." },
      {
        id: "4",
        speaker: "user" as const,
        text: "That sounds great, thank you for the information. I'm ready to get started. Where should I go and when are we starting?"
      },
      {
        id: "5",
        speaker: "ai" as const,
        text: "Head to the prep table with the green cutting boards. We'll start in about five minutes."
      }
    ];

    const missed = inferMissedGoalOutcomes(workshopScenario, history);
    expect(missed.some((outcome) => /confirm the next step/i.test(outcome))).toBe(false);

    expect(
      isUnfairFinalTurnGoalTip(
        {
          title: "Confirm the first step",
          suggestion:
            "You did ask where to go, but after the instructor answered, you could have confirmed the exact next action so you were fully aligned before starting.",
          insteadOf:
            "That sounds great, thank you for the information. I'm ready to get started. Where should I go and when are we starting?",
          example: "Got it—I’ll head to the prep table with the green cutting boards and wait for the first instruction."
        },
        history
      )
    ).toBe(true);
  });

  it("drops follow-up goal tips when the session ends after the ai replies to the user's last ask", () => {
    const history = [
      { id: "1", speaker: "ai" as const, text: "Welcome in. Checking in this evening?" },
      { id: "2", speaker: "user" as const, text: "Hi, I'm checking in under Green." },
      {
        id: "3",
        speaker: "ai" as const,
        text: "I have your reservation here. Do you want a casual dinner spot or something nicer?"
      },
      {
        id: "4",
        speaker: "user" as const,
        text: "Do you have one local dinner recommendation for my family?"
      },
      {
        id: "5",
        speaker: "ai" as const,
        text: "Absolutely — are you hoping for something casual or a sit-down dinner?"
      }
    ];

    expect(
      isUnfairFinalTurnGoalTip(
        {
          title: "Close the dinner recommendation loop",
          suggestion:
            "You asked for a recommendation, which is good, but the transcript ends before you follow up on their answer.",
          example: "That sounds great — what would you recommend if we want something family-friendly?"
        },
        history
      )
    ).toBe(true);
  });

  it("drops overly specific goal tips for beginners who asked what to do first", () => {
    const history = [
      { id: "1", speaker: "user" as const, text: "I'm new to the wheel. What should I do first?" },
      { id: "2", speaker: "ai" as const, text: "Welcome — grab some clay and I'll walk you through centering." }
    ];

    expect(
      isOverlySpecificBeginnerGoalTip(
        {
          title: "Ask about one specific step",
          suggestion:
            "You asked generally what to do first, but naming a step like centering would have made your request more targeted.",
          example: "Could you help me with centering the clay?"
        },
        history
      )
    ).toBe(true);
  });
});
