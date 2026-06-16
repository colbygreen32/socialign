import "./load-env.js";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requireAuth } from "./auth";
import {
  buildConversation,
  completeConversation,
  getBestScoresByScenarioForUserId,
  getBestCompletedConversationForScenario,
  getConversationById,
  insertConversation,
  updateConversationTranscript
} from "./conversations";
import { createFeedbackIssueId, insertFeedbackIssue, parseFeedbackIssueTarget } from "./feedback-issues";
import { buildFeedbackPrompt, buildRolePlayPrompt, MAX_USER_TURNS, parseFeedbackJson } from "./prompts";
import { generateScenario } from "./generate-scenario";
import { getScenarioById, insertScenario, listScenarios } from "./scenarios";
import { getElevenLabsVoiceId } from "./voice-profiles";
import { getOrCreateUserFromAuth } from "./users";
import type {
  ConversationMessage,
  CreateFeedbackIssueResponse,
  FeedbackReport,
  OpeningResponse,
  Scenario,
  ScenarioDetailResponse,
  TurnResponse,
  WordTiming
} from "@socialign/shared/types";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
const port = Number(process.env.PORT ?? 8787);

app.set("trust proxy", true);
app.use(express.json({ limit: "1mb" }));
app.use("/api", requireAuth);

app.get("/api/me", async (req, res) => {
  try {
    if (!req.auth) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const user = await getOrCreateUserFromAuth(req.auth);
    return res.json(user);
  } catch (error) {
    return handleError(res, error);
  }
});

app.get("/api/scenarios", async (req, res) => {
  try {
    if (!req.auth) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const user = await getOrCreateUserFromAuth(req.auth);
    const scenarios = await listScenarios();
    const bestScores = await getBestScoresByScenarioForUserId(user.id);
    const scenariosWithScores = scenarios.map((scenario) => ({
      ...scenario,
      bestScore: bestScores[scenario.id] ?? null
    }));

    return res.json(scenariosWithScores);
  } catch (error) {
    return handleError(res, error);
  }
});

app.get("/api/scenarios/:id", async (req, res) => {
  try {
    if (!req.auth) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const scenario = await getScenarioById(req.params.id);
    if (!scenario) {
      return res.status(404).json({ error: "Scenario not found." });
    }

    const user = await getOrCreateUserFromAuth(req.auth);
    const bestConversation = await getBestCompletedConversationForScenario(user.id, scenario.id);
    const response: ScenarioDetailResponse = {
      scenario,
      bestConversation: bestConversation ?? null
    };

    return res.json(response);
  } catch (error) {
    return handleError(res, error);
  }
});

app.post("/api/scenarios/generate", async (req, res) => {
  try {
    requireEnv(["OPENAI_API_KEY", "ELEVENLABS_API_KEY"]);

    const existingScenarios = await listScenarios();
    const themeHint = stringField(req.body.themeHint);
    const difficulty = parseDifficulty(req.body.difficulty);

    const scenario = await generateScenario(existingScenarios, { themeHint, difficulty });
    await insertScenario(scenario);

    return res.status(201).json(scenario);
  } catch (error) {
    return handleError(res, error);
  }
});

app.post("/api/opening", async (req, res) => {
  try {
    requireEnv(["ELEVENLABS_API_KEY"]);

    const scenario = await getScenarioById(stringField(req.body.scenarioId) ?? "");
    if (!scenario) {
      return res.status(400).json({ error: "Unknown scenario." });
    }

    const elevenLabsVoiceId = await getElevenLabsVoiceId(scenario.voiceId);
    const { audioBase64, audioMimeType, wordTimings } = await textToSpeech(
      scenario.openingLine,
      elevenLabsVoiceId,
      scenario.ttsModelId
    );

    const user = await getOrCreateUserFromAuth(req.auth!);
    const conversation = buildConversation({
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      userId: user.id,
      transcript: [{ id: "opening", speaker: "ai", text: scenario.openingLine }]
    });
    await insertConversation(conversation);

    const response: OpeningResponse = {
      conversationId: conversation.id,
      aiText: scenario.openingLine,
      audioBase64,
      audioMimeType,
      wordTimings
    };

    return res.json(response);
  } catch (error) {
    return handleError(res, error);
  }
});

app.post("/api/turn", upload.single("audio"), async (req, res) => {
  try {
    requireEnv(["OPENAI_API_KEY", "ELEVENLABS_API_KEY"]);

    const scenarioId = stringField(req.body.scenarioId);
    const scenario = scenarioId ? await getScenarioById(scenarioId) : undefined;
    if (!scenario) {
      return res.status(400).json({ error: "Unknown scenario." });
    }

    if (!req.file) {
      return res.status(400).json({ error: "Audio file is required." });
    }

    const history = parseHistory(req.body.history);
    const userTurnsSoFar = history.filter((message) => message.speaker === "user").length;
    if (userTurnsSoFar >= MAX_USER_TURNS) {
      return res.status(400).json({ error: "This session is already complete." });
    }

    const transcript = await transcribeAudio(req.file);
    const nextTurnIndex = userTurnsSoFar + 1;
    const speechActiveMs = parseSpeechActiveMs(req.body.speechActiveMs);
    const aiText = await generateRolePlayResponse(scenario, history, transcript, nextTurnIndex);
    const elevenLabsVoiceId = await getElevenLabsVoiceId(scenario.voiceId);
    const { audioBase64, audioMimeType, wordTimings } = await textToSpeech(
      aiText,
      elevenLabsVoiceId,
      scenario.ttsModelId
    );

    const response: TurnResponse = {
      transcript,
      aiText,
      audioBase64,
      audioMimeType,
      wordTimings,
      turnIndex: nextTurnIndex,
      isComplete: nextTurnIndex >= MAX_USER_TURNS
    };

    const conversationId = stringField(req.body.conversationId);
    if (conversationId) {
      const updatedTranscript: ConversationMessage[] = [
        ...history,
        {
          id: `user-turn-${nextTurnIndex}`,
          speaker: "user",
          text: transcript,
          ...(speechActiveMs ? { speechActiveMs } : {})
        },
        { id: `ai-turn-${nextTurnIndex}`, speaker: "ai", text: aiText }
      ];
      await updateConversationTranscript(conversationId, updatedTranscript);
    }

    return res.json(response);
  } catch (error) {
    return handleError(res, error);
  }
});

app.post("/api/feedback", async (req, res) => {
  try {
    requireEnv(["OPENAI_API_KEY"]);

    const scenario = await getScenarioById(stringField(req.body.scenarioId) ?? "");
    if (!scenario) {
      return res.status(400).json({ error: "Unknown scenario." });
    }

    const history = parseHistory(req.body.history);
    const userTurns = history.filter((message) => message.speaker === "user").length;
    if (userTurns < MAX_USER_TURNS) {
      return res.status(400).json({ error: "Feedback is available after 3 user turns." });
    }

    const feedback = await generateFeedback(scenario, history);

    const conversationId = stringField(req.body.conversationId);
    if (conversationId) {
      await completeConversation(conversationId, { transcript: history, feedback });
    }

    return res.json(feedback);
  } catch (error) {
    return handleError(res, error);
  }
});

app.post("/api/feedback-issues", async (req, res) => {
  try {
    const user = await getOrCreateUserFromAuth(req.auth!);
    const conversationId = stringField(req.body.conversationId);

    if (!conversationId) {
      return res.status(400).json({ error: "Conversation id is required." });
    }

    const conversation = await getConversationById(conversationId);
    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    if (conversation.userId !== user.id) {
      return res.status(403).json({ error: "You can only report issues for your own conversations." });
    }

    const comment = stringField(req.body.comment);
    if (!comment) {
      return res.status(400).json({ error: "Comment is required." });
    }

    if (comment.length > 2000) {
      return res.status(400).json({ error: "Comment must be 2000 characters or fewer." });
    }

    let target;
    try {
      target = parseFeedbackIssueTarget(req.body.target);
    } catch (parseError) {
      return res.status(400).json({
        error: parseError instanceof Error ? parseError.message : "Invalid feedback issue target."
      });
    }

    const issue = await insertFeedbackIssue({
      id: createFeedbackIssueId(),
      conversationId: conversation.id,
      userId: user.id,
      scenarioId: conversation.scenarioId,
      target,
      comment,
      addressed: false,
      createdAt: new Date().toISOString(),
      addressedAt: null
    });

    const response: CreateFeedbackIssueResponse = { issue };
    return res.status(201).json(response);
  } catch (error) {
    return handleError(res, error);
  }
});

if (process.env.NODE_ENV === "production") {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distPath = path.resolve(__dirname, "../../web/dist");
  app.use(express.static(distPath));
  app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}

if (process.env.NODE_ENV !== "test") {
  const missingCognito = ["COGNITO_USER_POOL_ID", "COGNITO_CLIENT_ID"].filter((name) => !process.env[name]?.trim());
  if (missingCognito.length) {
    console.warn(`Warning: missing ${missingCognito.join(", ")}. Run npm run setup:cognito with admin AWS credentials.`);
  }

  app.listen(port, () => {
    console.log(`API server listening on http://localhost:${port}`);
  });
}

function requireEnv(names: string[]) {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) {
    const error = new Error(`Missing environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
    error.name = "ConfigError";
    throw error;
  }
}

function stringField(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseDifficulty(value: unknown): Scenario["difficulty"] | undefined {
  if (value === "easy" || value === "medium" || value === "hard") {
    return value;
  }
  return undefined;
}

function parseHistory(value: unknown): ConversationMessage[] {
  if (typeof value !== "string") {
    throw badRequest("History must be a JSON string.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw badRequest("History must be valid JSON.");
  }

  if (!Array.isArray(parsed)) {
    throw badRequest("History must be an array.");
  }

  return parsed.map((message) => {
    if (
      !message ||
      typeof message !== "object" ||
      !("speaker" in message) ||
      !("text" in message) ||
      !("id" in message) ||
      (message.speaker !== "user" && message.speaker !== "ai") ||
      typeof message.text !== "string" ||
      typeof message.id !== "string"
    ) {
      throw badRequest("History contains an invalid message.");
    }

    const speechActiveMs =
      "speechActiveMs" in message &&
      typeof (message as ConversationMessage).speechActiveMs === "number" &&
      (message as ConversationMessage).speechActiveMs! > 0
        ? Math.round((message as ConversationMessage).speechActiveMs!)
        : undefined;
    const speechWpm =
      "speechWpm" in message &&
      typeof (message as ConversationMessage).speechWpm === "number" &&
      (message as ConversationMessage).speechWpm! > 0
        ? Math.round((message as ConversationMessage).speechWpm!)
        : undefined;

    return {
      id: message.id,
      speaker: message.speaker,
      text: message.text,
      ...(speechActiveMs ? { speechActiveMs } : {}),
      ...(speechWpm ? { speechWpm } : {})
    };
  });
}

function parseSpeechActiveMs(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed);
    }
  }

  return undefined;
}

async function transcribeAudio(file: Express.Multer.File) {
  if (!file.buffer?.length) {
    throw new Error("Audio file was empty.");
  }

  const { filename, mimeType } = audioUploadDetails(file);
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(file.buffer)], { type: mimeType });
  formData.append("file", blob, filename);
  formData.append("model", process.env.OPENAI_TRANSCRIBE_MODEL ?? "gpt-4o-transcribe");
  formData.append(
    "prompt",
    "Transcribe the speaker verbatim. Preserve filler words and disfluencies such as um, umm, uhhh, uh, like, you know, false starts, and repeated words. Do not clean up the wording."
  );

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: formData
  });

  if (!response.ok) {
    throw new Error(`OpenAI transcription failed: ${await response.text()}`);
  }

  const data = (await response.json()) as { text?: string };
  if (!data.text?.trim()) {
    throw new Error("OpenAI transcription returned no text.");
  }

  return data.text.trim();
}

function audioUploadDetails(file: Express.Multer.File) {
  const originalName = file.originalname?.trim() || "turn.m4a";
  const extension = path.extname(originalName).toLowerCase() || ".m4a";
  const mimeByExtension: Record<string, string> = {
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
    ".caf": "audio/x-caf"
  };
  const mimeType =
    mimeByExtension[extension] ??
    (file.mimetype && file.mimetype !== "application/octet-stream" ? file.mimetype : "audio/mp4");
  const filename = originalName.includes(".") ? originalName : `turn${extension}`;

  return { filename, mimeType };
}

async function generateRolePlayResponse(
  scenario: NonNullable<Awaited<ReturnType<typeof getScenarioById>>>,
  history: ConversationMessage[],
  transcript: string,
  nextTurnIndex: number
) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: openAiJsonHeaders(),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-5.4-mini",
      messages: buildRolePlayPrompt(scenario, history, transcript, nextTurnIndex),
      temperature: 0.8
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI role-play response failed: ${await response.text()}`);
  }

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("OpenAI role-play response returned no text.");
  }

  return content;
}

async function generateFeedback(
  scenario: NonNullable<Awaited<ReturnType<typeof getScenarioById>>>,
  history: ConversationMessage[]
): Promise<FeedbackReport> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: openAiJsonHeaders(),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-5.4-mini",
      messages: buildFeedbackPrompt(scenario, history),
      response_format: { type: "json_object" },
      temperature: 0.2
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI feedback response failed: ${await response.text()}`);
  }

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return parseFeedbackJson(data.choices?.[0]?.message?.content ?? "", history, scenario);
}

async function textToSpeech(text: string, voiceId: string, modelId: string) {
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.75
      }
    })
  });

  if (!response.ok) {
    throw new Error(`ElevenLabs text-to-speech failed: ${await response.text()}`);
  }

  const data = (await response.json()) as {
    audio_base64?: string;
    normalized_alignment?: ElevenLabsAlignment;
    alignment?: ElevenLabsAlignment;
  };

  if (!data.audio_base64) {
    throw new Error("ElevenLabs text-to-speech returned no audio.");
  }

  return {
    audioBase64: data.audio_base64,
    audioMimeType: "audio/mpeg",
    wordTimings: toWordTimings(data.normalized_alignment ?? data.alignment)
  };
}

interface ElevenLabsAlignment {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
}

export function toWordTimings(alignment?: ElevenLabsAlignment): WordTiming[] {
  if (
    !alignment?.characters?.length ||
    !alignment.character_start_times_seconds?.length ||
    !alignment.character_end_times_seconds?.length
  ) {
    return [];
  }

  const timings: WordTiming[] = [];
  let currentWord = "";
  let wordStart: number | null = null;
  let wordEnd = 0;

  alignment.characters.forEach((character, index) => {
    const start = alignment.character_start_times_seconds?.[index];
    const end = alignment.character_end_times_seconds?.[index];
    if (typeof start !== "number" || typeof end !== "number") {
      return;
    }

    if (/\s/.test(character)) {
      if (currentWord && wordStart !== null) {
        timings.push({ word: currentWord, start: wordStart, end: wordEnd });
      }
      currentWord = "";
      wordStart = null;
      return;
    }

    if (wordStart === null) {
      wordStart = start;
    }
    currentWord += character;
    wordEnd = end;
  });

  if (currentWord && wordStart !== null) {
    timings.push({ word: currentWord, start: wordStart, end: wordEnd });
  }

  return timings;
}

function openAiJsonHeaders() {
  return {
    Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    "Content-Type": "application/json"
  };
}

function badRequest(message: string) {
  const error = new Error(message);
  error.name = "BadRequest";
  return error;
}

function handleError(res: express.Response, error: unknown) {
  if (error instanceof Error) {
    if (error.name === "BadRequest") {
      return res.status(400).json({ error: error.message });
    }

    if (error.name === "ConfigError") {
      return res.status(500).json({ error: error.message });
    }

    console.error(error);
    return res.status(500).json({ error: "Something went wrong while processing the conversation." });
  }

  return res.status(500).json({ error: "Unexpected server error." });
}
