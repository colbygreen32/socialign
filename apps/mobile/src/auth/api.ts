import { fetchAuthSession } from "aws-amplify/auth";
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
