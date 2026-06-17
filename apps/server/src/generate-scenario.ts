import sharp from "sharp";
import type { Scenario, Voice } from "@socialign/shared/types";
import { syncVoicesFromElevenLabs } from "./elevenlabs-sync";
import { listVoicesExcluding } from "./voice-profiles";
import { voicePersonalitySummary } from "./voice-labels";
import { uploadScenarioImage } from "./s3";
import { synthesizeAndStoreOpeningAudio } from "./opening-audio";

const ttsModelId = "eleven_flash_v2_5";
export const scenarioImageWidth = 472;
export const scenarioImageHeight = 1024;
export const scenarioImageAspectRatio = "9:19.5";
export const scenarioImageFraming =
  "Environmental portrait with a wide, zoomed-out camera: three-quarter to knee-up framing. The person should take up roughly 40-50% of the frame height, centered with generous headroom and plenty of visible setting above, beside, and behind them. Never a tight bust, chest-up, or face close-up.";

export interface GenerateScenarioOptions {
  themeHint?: string;
  difficulty?: Scenario["difficulty"];
}

export interface GeneratedScenarioDraft {
  voiceId: string;
  title: string;
  difficulty: Scenario["difficulty"];
  userRole: string;
  aiRole: string;
  setting: string;
  goal: string;
  openingLine: string;
  persona: {
    gender: "female" | "male" | "neutral";
    ageRange: "young" | "adult" | "mature";
    accent: string;
    appearance: string;
    ethnicity?: string;
  };
  imagePrompt: string;
  differentiationNote: string;
}

interface ExistingScenarioSummary {
  title: string;
  userRole: string;
  aiRole: string;
  setting: string;
  goal: string;
  difficulty: Scenario["difficulty"];
}

export async function generateScenario(
  existingScenarios: Scenario[],
  options: GenerateScenarioOptions = {}
): Promise<Scenario> {
  await syncVoicesFromElevenLabs();

  const usedVoiceIds = existingScenarios.map((scenario) => scenario.voiceId);
  const availableVoices = await listVoicesExcluding(usedVoiceIds);
  if (!availableVoices.length) {
    throw new Error("No unused voices are available. Run npm run sync:voices or retire a scenario voice.");
  }

  const draft = await generateScenarioDraft(
    existingScenarios.map(summarizeScenario),
    availableVoices,
    options
  );
  const selectedVoice = availableVoices.find((voice) => voice.id === draft.voiceId);
  if (!selectedVoice) {
    throw new Error("Generated scenario selected a voice that is not available.");
  }

  const id = createScenarioId(draft.title);
  const imageBuffer = await generateScenarioImage(draft.imagePrompt, draft.aiRole);
  const imageUrl = await uploadScenarioImage(id, imageBuffer);
  const openingAudio = await synthesizeAndStoreOpeningAudio({
    id,
    openingLine: draft.openingLine,
    voiceId: selectedVoice.id,
    ttsModelId
  });

  return {
    id,
    title: draft.title,
    voiceId: selectedVoice.id,
    ttsModelId,
    createdAt: new Date().toISOString(),
    difficulty: draft.difficulty,
    imageUrl,
    userRole: draft.userRole,
    aiRole: draft.aiRole,
    setting: draft.setting,
    goal: draft.goal,
    openingLine: draft.openingLine,
    openingAudioUrl: openingAudio.openingAudioUrl,
    openingWordTimings: openingAudio.openingWordTimings
  };
}

function summarizeScenario(scenario: Scenario): ExistingScenarioSummary {
  return {
    title: scenario.title,
    userRole: scenario.userRole,
    aiRole: scenario.aiRole,
    setting: scenario.setting,
    goal: scenario.goal,
    difficulty: scenario.difficulty
  };
}

export async function generateScenarioDraft(
  existingScenarios: ExistingScenarioSummary[],
  availableVoices: Voice[],
  options: GenerateScenarioOptions
): Promise<GeneratedScenarioDraft> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-5.4-mini",
      temperature: 0.95,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: buildGenerationSystemPrompt()
        },
        {
          role: "user",
          content: buildGenerationUserPrompt(existingScenarios, availableVoices, options)
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI scenario generation failed: ${await response.text()}`);
  }

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const allowedVoiceIds = new Set(availableVoices.map((voice) => voice.id));
  return parseGeneratedScenarioDraft(data.choices?.[0]?.message?.content ?? "", allowedVoiceIds);
}

function buildGenerationSystemPrompt() {
  return [
    "You create original social conversation practice scenarios for Socialign.",
    "Each scenario is a short spoken role-play where the user practices everyday social skills.",
    "Role contract: userRole is who the human practices as. aiRole is the AI character they talk to.",
    "The openingLine is always the first line spoken aloud by the AI as aiRole when the session starts—never userRole dialogue.",
    "goal describes what the human practicing as userRole should accomplish — one short outcome-oriented paragraph the user reads before starting.",
    "persona and imagePrompt must depict aiRole only—the person the user sees in the portrait and hears in conversation.",
    "You must choose exactly one voiceId from the available voices list provided by the user.",
    "Build aiRole, persona, imagePrompt, and openingLine to fit the selected voice's gender, ageRange, accent, and personality.",
    "If the situation would normally have the user speak first, still write an openingLine for aiRole that naturally opens the exchange (for example a greeting or welcome), not the user's eventual request.",
    "Invent a distinct AI character the user will talk to. Prioritize diversity across age, gender presentation, ethnicity, background, setting, and social dynamic.",
    "Avoid repeating or closely mirroring existing scenarios in setting, roles, goals, or social context.",
    "Return JSON only with keys:",
    "voiceId, title, difficulty, userRole, aiRole, setting, goal, openingLine, persona, imagePrompt, differentiationNote.",
    "persona must include gender (female|male|neutral), ageRange (young|adult|mature), accent (string matching the selected voice), appearance (1-2 sentences describing aiRole), and optional ethnicity.",
    "Write goal as 1-3 sentences describing the outcome the user should achieve — not a hidden checklist. Cover what to accomplish, not politeness or warmth (those are scored separately).",
    "openingLine must sound natural when spoken aloud by aiRole and must match aiRole's perspective.",
    "imagePrompt must describe a photorealistic vertical portrait of ONLY the aiRole character in their environment.",
    `The portrait must be taller than wide (${scenarioImageAspectRatio} aspect ratio), like the existing Socialign scenario art: one person facing camera, ${scenarioImageFraming.toLowerCase()}, no text, no logos, no extra people.`,
    "In imagePrompt, describe a wide environmental portrait with specific background and setting details; the person should feel noticeably smaller in frame with the location clearly readable.",
    'Good example: userRole "Customer", aiRole "Store associate", openingLine "Hi, welcome in—how can I help you today?"',
    'Bad example: userRole "Customer", aiRole "Store associate", openingLine "Hi, I bought this and want to return it" (that is the customer speaking, not the associate).'
  ].join(" ");
}

function buildGenerationUserPrompt(
  existingScenarios: ExistingScenarioSummary[],
  availableVoices: Voice[],
  options: GenerateScenarioOptions
) {
  const lines = [
    "Available voices (pick exactly one voiceId):",
    JSON.stringify(availableVoices.map(voicePersonalitySummary), null, 2),
    "Existing scenarios to differentiate from:",
    JSON.stringify(existingScenarios, null, 2)
  ];

  if (options.themeHint?.trim()) {
    lines.push(`User theme hint: ${options.themeHint.trim()}`);
  }

  if (options.difficulty) {
    lines.push(`Preferred difficulty: ${options.difficulty}`);
  } else {
    lines.push("Choose an appropriate difficulty: easy, medium, or hard.");
  }

  lines.push(
    "Create one fresh scenario that feels meaningfully different from the existing list.",
    "Choose a voice that increases overall diversity across the catalog."
  );

  return lines.join("\n\n");
}

export function parseGeneratedScenarioDraft(content: string, allowedVoiceIds: Set<string>): GeneratedScenarioDraft {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("OpenAI scenario generation returned invalid JSON.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("OpenAI scenario generation returned an empty object.");
  }

  const record = parsed as Record<string, unknown>;
  const voiceId = typeof record.voiceId === "string" ? record.voiceId.trim() : "";
  if (!voiceId || !allowedVoiceIds.has(voiceId)) {
    throw new Error("Generated scenario selected an invalid or unavailable voice.");
  }

  const persona = record.persona;
  if (!persona || typeof persona !== "object") {
    throw new Error("Generated scenario is missing persona details.");
  }

  const personaRecord = persona as Record<string, unknown>;
  const gender = personaRecord.gender;
  const ageRange = personaRecord.ageRange;
  const appearance = personaRecord.appearance;

  if (gender !== "female" && gender !== "male" && gender !== "neutral") {
    throw new Error("Generated persona has an invalid gender.");
  }

  if (ageRange !== "young" && ageRange !== "adult" && ageRange !== "mature") {
    throw new Error("Generated persona has an invalid age range.");
  }

  if (typeof appearance !== "string" || !appearance.trim()) {
    throw new Error("Generated persona is missing appearance details.");
  }

  const accent = personaRecord.accent;
  if (typeof accent !== "string" || !accent.trim()) {
    throw new Error("Generated persona has an invalid accent.");
  }

  const difficulty = record.difficulty;
  if (difficulty !== "easy" && difficulty !== "medium" && difficulty !== "hard") {
    throw new Error("Generated scenario has an invalid difficulty.");
  }

  const strings = ["title", "userRole", "aiRole", "setting", "goal", "openingLine", "imagePrompt", "differentiationNote"];
  for (const key of strings) {
    if (typeof record[key] !== "string" || !String(record[key]).trim()) {
      throw new Error(`Generated scenario is missing ${key}.`);
    }
  }

  return {
    voiceId,
    title: String(record.title).trim(),
    difficulty,
    userRole: String(record.userRole).trim(),
    aiRole: String(record.aiRole).trim(),
    setting: String(record.setting).trim(),
    goal: String(record.goal).trim(),
    openingLine: String(record.openingLine).trim(),
    persona: {
      gender,
      ageRange,
      accent: accent.trim().toLowerCase(),
      appearance: appearance.trim(),
      ethnicity: typeof personaRecord.ethnicity === "string" ? personaRecord.ethnicity.trim() : undefined
    },
    imagePrompt: String(record.imagePrompt).trim(),
    differentiationNote: String(record.differentiationNote).trim()
  };
}

export function createScenarioId(title: string) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${slug || "scenario"}-${suffix}`;
}

export const scenarioImageSizes = ["1024x1024", "1024x1536", "1536x1024"] as const;
export type ScenarioImageSize = (typeof scenarioImageSizes)[number];
export type ScenarioImageQuality = "low" | "medium" | "high";

export function resolveScenarioImageQuality(value?: string): ScenarioImageQuality {
  const resolved = value ?? process.env.OPENAI_IMAGE_QUALITY;
  if (resolved === "medium" || resolved === "high") {
    return resolved;
  }

  return "low";
}

export function resolveScenarioImageSize(value?: string): ScenarioImageSize {
  const resolved = value ?? process.env.OPENAI_IMAGE_SIZE;
  if (resolved === "1024x1024" || resolved === "1536x1024") {
    return resolved;
  }

  return "1024x1536";
}

export function resolveScenarioImageModel(value?: string) {
  const resolved = value ?? process.env.OPENAI_IMAGE_MODEL;
  return resolved?.trim() || "gpt-image-1-mini";
}

export function buildScenarioImageRequestBody(imagePrompt: string, aiRole: string) {
  return {
    model: resolveScenarioImageModel(),
    prompt: buildScenarioImagePrompt(imagePrompt, aiRole),
    n: 1,
    size: resolveScenarioImageSize(),
    quality: resolveScenarioImageQuality()
  };
}

export function buildScenarioImagePrompt(imagePrompt: string, aiRole: string) {
  return [
    imagePrompt,
    `Portrait subject is the ${aiRole} only.`,
    `Vertical portrait composition with a ${scenarioImageAspectRatio} aspect ratio (taller than wide).`,
    `Photorealistic conversational portrait of exactly one person facing the camera in a setting that matches the scenario. ${scenarioImageFraming}`,
    "Match the look of existing Socialign scenario art: natural lighting, realistic skin tones, a wide readable background with the setting as prominent as the person, no text, no logos, no watermark, no extra people."
  ].join(" ");
}

export async function generateScenarioImage(imagePrompt: string, aiRole: string): Promise<Buffer> {
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(buildScenarioImageRequestBody(imagePrompt, aiRole))
  });

  if (!response.ok) {
    throw new Error(`OpenAI image generation failed: ${await response.text()}`);
  }

  const data = (await response.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  };

  const image = data.data?.[0];
  if (!image) {
    throw new Error("OpenAI image generation returned no image.");
  }

  let sourceBuffer: Buffer;
  if (image.b64_json) {
    sourceBuffer = Buffer.from(image.b64_json, "base64");
  } else if (image.url) {
    const imageResponse = await fetch(image.url);
    if (!imageResponse.ok) {
      throw new Error("Could not download generated scenario image.");
    }
    sourceBuffer = Buffer.from(await imageResponse.arrayBuffer());
  } else {
    throw new Error("OpenAI image generation returned no image data.");
  }

  return sharp(sourceBuffer)
    .resize(scenarioImageWidth, scenarioImageHeight, { fit: "cover", position: "centre" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}
