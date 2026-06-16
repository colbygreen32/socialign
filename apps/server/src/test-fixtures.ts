import type { Scenario } from "@socialign/shared/types";

const testVoiceId = "000000000000000000000000";
const testCreatedAt = "2026-01-01T00:00:00.000Z";

export const coffeeShopScenario: Scenario = {
  id: "coffee-shop-chat",
  title: "Coffee Shop Chat",
  voiceId: testVoiceId,
  ttsModelId: "eleven_flash_v2_5",
  createdAt: testCreatedAt,
  difficulty: "easy",
  userRole: "Customer",
  aiRole: "Barista",
  setting: "You're at a neighborhood coffee shop on a quiet morning.",
  goal:
    "Reply to the barista's greeting, place a simple order, ask one friendly question, follow up on their answer, and learn one small thing about them.",
  openingLine: "Hi there, what can I get started for you today?"
};

export const coworkerScenario: Scenario = {
  id: "coworker-favor",
  title: "Ask a Coworker for Help",
  voiceId: testVoiceId,
  ttsModelId: "eleven_flash_v2_5",
  createdAt: testCreatedAt,
  difficulty: "hard",
  userRole: "Teammate",
  aiRole: "Coworker",
  setting: "You're in the office kitchen before afternoon meetings.",
  goal:
    "Open naturally, state the specific favor you need, explain why it matters, respond to their questions or constraints, and agree on how or when they can help.",
  openingLine: "Oh hey — grabbing a coffee before the afternoon meetings?"
};

export const uberScenario: Scenario = {
  id: "uber-small-talk",
  title: "Uber Small Talk",
  voiceId: testVoiceId,
  ttsModelId: "eleven_flash_v2_5",
  createdAt: testCreatedAt,
  difficulty: "medium",
  userRole: "Passenger",
  aiRole: "Uber driver",
  setting: "You're in the back seat of an Uber heading across town.",
  goal:
    "Start the conversation naturally, ask follow-up questions, respond to what the driver shares, and find out something specific about their life, interests, or day.",
  openingLine: "Hey, how's your day going so far?"
};
