import { fetchAuthSession } from "aws-amplify/auth";
import * as FileSystem from "expo-file-system/legacy";
import type { CreateFeedbackIssueRequest, CreateFeedbackIssueResponse, TurnResponse } from "@socialign/shared/types";
import { API_BASE_URL } from "@/lib/config";

const DEFAULT_TIMEOUT_MS = 12_000;
export const SCENARIO_GENERATE_TIMEOUT_MS = 120_000;

export type AuthFetchInit = RequestInit & {
  timeoutMs?: number;
};

function withTimeout<T>(promise: Promise<T>, message: string, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise
      .then((value) => {
        clearTimeout(timeoutId);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        reject(error);
      });
  });
}

export async function getAuthSession() {
  return withTimeout(fetchAuthSession(), "Session check timed out. Try signing in again.");
}

function absoluteApiUrl(input: string | URL | Request) {
  if (typeof input !== "string") {
    return input;
  }

  if (/^https?:\/\//i.test(input)) {
    return input;
  }

  return `${API_BASE_URL}${input.startsWith("/") ? input : `/${input}`}`;
}

export async function authFetch(input: string | URL | Request, init: AuthFetchInit = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchInit } = init;
  const session = await getAuthSession();
  const token = session.tokens?.idToken?.toString();

  if (!token) {
    throw new Error("Not authenticated.");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const headers = new Headers(fetchInit.headers);
  headers.set("Authorization", `Bearer ${token}`);

  try {
    return await fetch(absoluteApiUrl(input), {
      ...fetchInit,
      headers,
      signal: fetchInit.signal ?? controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function readApiError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "The server returned an error.";
  } catch {
    return "The server returned an error.";
  }
}

function readUploadError(body: string) {
  try {
    const data = JSON.parse(body) as { error?: string };
    return data.error ?? "The server returned an error.";
  } catch {
    return "The server returned an error.";
  }
}

export async function uploadTurnRecording(uri: string, fields: Record<string, string>) {
  const session = await getAuthSession();
  const token = session.tokens?.idToken?.toString();

  if (!token) {
    throw new Error("Not authenticated.");
  }

  const result = await FileSystem.uploadAsync(`${API_BASE_URL}/api/turn`, uri, {
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: "audio",
    mimeType: "audio/mp4",
    parameters: fields,
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (result.status < 200 || result.status >= 300) {
    throw new Error(readUploadError(result.body));
  }

  return JSON.parse(result.body) as TurnResponse;
}

export async function submitFeedbackIssue(input: CreateFeedbackIssueRequest) {
  const response = await authFetch(`${API_BASE_URL}/api/feedback-issues`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  return (await response.json()) as CreateFeedbackIssueResponse;
}
