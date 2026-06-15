import type { Scenario } from "../shared/types";

const assetsBaseUrl =
  process.env.SCENARIO_ASSETS_BASE_URL ??
  "https://socialign-assets-142517506420.s3.us-east-1.amazonaws.com";

function scenarioImageUrl(filename: string) {
  return `${assetsBaseUrl}/scenarios/${filename}`;
}

export const scenarioSeedData: Scenario[] = [
  {
    id: "coffee-shop-chat",
    title: "Coffee Shop Chat",
    voiceId: "FGY2WhTYpPnrIDTdsKH5",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "female", ageRange: "adult", accent: "american", voiceName: "Laura" },
    difficulty: "easy",
    imageUrl: scenarioImageUrl("coffee-shop-chat.png"),
    userRole: "Customer",
    aiRole: "Barista",
    setting:
      "You're at a neighborhood coffee shop on a quiet morning. The barista is taking orders at the counter and has a little time to chat.",
    goal:
      "Place a simple order and find out one small thing about the barista, such as how their shift is going or what drink they recommend.",
    openingLine: "Hi there, what can I get started for you today?",
    successCriteria: [
      "Responds naturally to the greeting",
      "Makes a clear and simple request",
      "Asks one friendly question",
      "Listens and follows up on the answer",
      "Keeps the exchange relaxed and brief"
    ]
  },
  {
    id: "library-help-desk",
    title: "Ask a Librarian for Help",
    voiceId: "EXAVITQu4vr4xnSDxMaL",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "female", ageRange: "young", accent: "american", voiceName: "Bella" },
    difficulty: "easy",
    imageUrl: scenarioImageUrl("library-help-desk.png"),
    userRole: "Library visitor",
    aiRole: "Librarian",
    setting:
      "You're at a quiet public library and need help finding a book on a topic you're interested in. The librarian at the help desk seems available.",
    goal:
      "Explain what you're looking for, answer a clarifying question, and leave with a useful recommendation or direction.",
    openingLine: "Hi — what can I help you find today?",
    successCriteria: [
      "Responds naturally to the greeting",
      "Explains the request clearly",
      "Answers a follow-up question",
      "Asks for one recommendation or clarification",
      "Leaves with a clear next step"
    ]
  },
  {
    id: "uber-small-talk",
    title: "Uber Small Talk",
    voiceId: "NQMJRVvPew6HsaebYnZj",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "male", ageRange: "adult", accent: "american", voiceName: "Drew" },
    difficulty: "medium",
    imageUrl: scenarioImageUrl("uber-small-talk.png"),
    userRole: "Passenger",
    aiRole: "Uber driver",
    setting:
      "You're in the back seat of an Uber heading across town. The driver picked you up a few minutes ago and seems open to conversation.",
    goal:
      "Start a natural conversation and find out something specific about the driver's life, interests, or day.",
    openingLine: "Hey, how's your day going so far?",
    successCriteria: [
      "Opens with a relaxed, situational comment or question",
      "Asks open-ended follow-up questions",
      "Shares a little without taking over the conversation",
      "Responds to details the driver gives",
      "Finds out one specific thing about the driver"
    ]
  },
  {
    id: "conference-networking",
    title: "Conference Networking",
    voiceId: "nPczCjzI2devNBz1zQrb",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "male", ageRange: "adult", accent: "american", voiceName: "Brian" },
    difficulty: "hard",
    imageUrl: scenarioImageUrl("conference-networking.png"),
    userRole: "Conference attendee",
    aiRole: "Fellow attendee",
    setting:
      "You're at a networking event for tech companies. A session on teamwork just let out, and people are looking for a seat and someone to talk to.",
    goal:
      "Introduce yourself clearly, share what brought you to the event, and leave with one natural reason to stay in touch.",
    openingLine: "Mind if I join you? That last session on teamwork was pretty packed.",
    successCriteria: [
      "Opens with a brief, natural introduction",
      "Asks thoughtful open-ended questions",
      "Finds a connection or follow-up thread in what they share",
      "Shares a little about themselves without dominating",
      "Learns one specific detail about the other person"
    ]
  },
  {
    id: "hotel-check-in",
    title: "Hotel Check-In",
    voiceId: "QdXBkuTz3N5kZdpJ53ix",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "female", ageRange: "mature", accent: "american", voiceName: "Matilda" },
    difficulty: "medium",
    imageUrl: scenarioImageUrl("hotel-check-in.png"),
    userRole: "Guest",
    aiRole: "Front desk clerk",
    setting:
      "You've just walked into a boutique hotel after a long day of travel. The front desk clerk is checking in a few guests during a quiet evening lull.",
    goal:
      "Check in smoothly, confirm your reservation details, and ask for one local dinner recommendation.",
    openingLine: "Welcome in. Checking in this evening?",
    successCriteria: [
      "Responds naturally to the greeting",
      "Provides or confirms the necessary check-in details",
      "Asks one clear question about the area or stay",
      "Listens and follows up on the answer",
      "Keeps the exchange efficient and friendly"
    ]
  },
  {
    id: "coworker-favor",
    title: "Ask a Coworker for Help",
    voiceId: "iP95p4xoKVk53GoZ742B",
    ttsModelId: "eleven_flash_v2_5",
    voiceParams: { gender: "male", ageRange: "young", accent: "american", voiceName: "Chris" },
    difficulty: "hard",
    imageUrl: scenarioImageUrl("coworker-favor.png"),
    userRole: "Teammate",
    aiRole: "Coworker",
    setting:
      "You're in the office kitchen and run into a coworker who worked on your project earlier. You hit a snag on a deliverable due later today and need their input on one specific thing.",
    goal:
      "Ask clearly for a specific favor, explain why it matters, and agree on how or when they can help.",
    openingLine: "Oh hey — grabbing a coffee before the afternoon meetings?",
    successCriteria: [
      "Opens naturally without over-apologizing",
      "States the specific ask clearly",
      "Gives enough context without over-explaining",
      "Responds to their questions or constraints",
      "Leaves with a clear next step or agreement"
    ]
  }
];
