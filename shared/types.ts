export type Speaker = "user" | "ai";

export type VoiceGender = "female" | "male" | "neutral";
export type VoiceAgeRange = "young" | "adult" | "mature";

export interface Voice {
  id: string;
  elevenLabsVoiceId: string;
  name: string;
  gender: VoiceGender | null;
  ageRange: VoiceAgeRange | null;
  accent: string | null;
  descriptive: string | null;
  category: string | null;
  syncedAt: string;
}

export interface Scenario {
  id: string;
  title: string;
  voiceId: string;
  ttsModelId: string;
  createdAt: string;
  bestScore?: number | null;
  difficulty: "easy" | "medium" | "hard";
  imageUrl?: string;
  userRole: string;
  aiRole: string;
  setting: string;
  goal: string;
  openingLine: string;
}

export interface ConversationMessage {
  id: string;
  speaker: Speaker;
  text: string;
  wordTimings?: WordTiming[];
  speechActiveMs?: number;
  speechWpm?: number;
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface TurnResponse {
  transcript: string;
  aiText: string;
  audioBase64: string;
  audioMimeType: string;
  wordTimings: WordTiming[];
  turnIndex: number;
  isComplete: boolean;
}

export interface OpeningResponse {
  conversationId: string;
  aiText: string;
  audioBase64: string;
  audioMimeType: string;
  wordTimings: WordTiming[];
}

export interface ScoreCategory {
  score: number;
  note: string;
  tips: CategoryTip[];
}

export interface CategoryTip {
  title?: string;
  suggestion: string;
  example: string;
  insteadOf?: string;
}

export interface FillerOccurrence {
  term: string;
  before: string;
  filler: string;
  after: string;
}

export type PacingRating = "really_good" | "good" | "medium" | "bad" | "unknown";

export interface FeedbackReport {
  overallScore: number;
  categories: {
    goal: ScoreCategory;
    warmth: ScoreCategory;
    fluency: ScoreCategory;
    concision: ScoreCategory;
    fillerWords: ScoreCategory;
  };
  detectedFillers: string[];
  fillerOccurrences: FillerOccurrence[];
  pacingWpm?: number | null;
  pacingRating?: PacingRating;
  wentWell: string[];
  couldImprove: string[];
}

export interface ScenarioDetailResponse {
  scenario: Scenario;
  bestConversation: Conversation | null;
}

export interface GenerateScenarioRequest {
  themeHint?: string;
  difficulty?: Scenario["difficulty"];
}

export interface User {
  id: string;
  cognitoSub: string;
  email: string;
  firstName: string;
  lastName: string;
  createdAt: string;
}

export type ConversationStatus = "started" | "completed";

export interface Conversation {
  id: string;
  userId: string;
  scenarioId: string;
  scenarioTitle: string;
  status: ConversationStatus;
  transcript: ConversationMessage[];
  feedback: FeedbackReport | null;
  overallScore: number | null;
  completedUserTurns: number;
  startedAt: string;
  completedAt: string | null;
}
