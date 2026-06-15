import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const candidates = [
    process.env.SOCIALIGN_ENV_FILE,
    path.resolve(moduleDir, "../../../.env"),
    path.resolve(process.cwd(), ".env")
  ].filter((value): value is string => Boolean(value));

  for (const envPath of candidates) {
    if (existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      return envPath;
    }
  }

  return undefined;
}

const loadedEnvPath = loadEnv();

export function getOpenAiConfig() {
  const apiKey = process.env.OPENAI_ADMIN_API_KEY ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Missing OpenAI API key. Set OPENAI_ADMIN_API_KEY or OPENAI_API_KEY in your environment or .env file."
    );
  }

  const baseUrl = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const organization = process.env.OPENAI_ORG_ID;
  const project = process.env.OPENAI_PROJECT_ID;

  return { apiKey, baseUrl, organization, project, loadedEnvPath };
}

export async function openAiRequest(
  method: string,
  endpoint: string,
  options: {
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
    multipart?: FormData;
  } = {}
) {
  const { apiKey, baseUrl, organization, project } = getOpenAiConfig();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${baseUrl}${normalizedEndpoint}`);

  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`
  };

  if (organization) {
    headers["OpenAI-Organization"] = organization;
  }

  if (project) {
    headers["OpenAI-Project"] = project;
  }

  let body: BodyInit | undefined;
  if (options.multipart) {
    body = options.multipart;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await fetch(url, { method, headers, body });
  const contentType = response.headers.get("content-type") ?? "";
  const responseText = await response.text();

  let parsed: unknown = responseText;
  if (contentType.includes("application/json") && responseText) {
    try {
      parsed = JSON.parse(responseText);
    } catch {
      parsed = responseText;
    }
  }

  if (!response.ok) {
    const detail =
      typeof parsed === "object" && parsed && "error" in parsed
        ? JSON.stringify((parsed as { error: unknown }).error)
        : responseText;
    throw new Error(`OpenAI ${method} ${normalizedEndpoint} failed (${response.status}): ${detail}`);
  }

  return {
    status: response.status,
    contentType,
    data: parsed
  };
}

export function asJsonText(value: unknown) {
  return JSON.stringify(value, null, 2);
}
