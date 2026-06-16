import { fetchAuthSession } from "aws-amplify/auth";

const DEFAULT_TIMEOUT_MS = 12_000;
export const SCENARIO_GENERATE_TIMEOUT_MS = 120_000;

export type AuthFetchInit = RequestInit & {
  timeoutMs?: number;
};

function withTimeout<T>(promise: Promise<T>, message: string, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise
      .then((value) => {
        window.clearTimeout(timeoutId);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timeoutId);
        reject(error);
      });
  });
}

export async function getAuthSession() {
  return withTimeout(fetchAuthSession(), "Session check timed out. Try signing in again.");
}

export async function authFetch(input: RequestInfo | URL, init: AuthFetchInit = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...fetchInit } = init;
  const session = await getAuthSession();
  const token = session.tokens?.idToken?.toString();

  if (!token) {
    throw new Error("Not authenticated.");
  }

  const headers = new Headers(fetchInit.headers);
  headers.set("Authorization", `Bearer ${token}`);

  try {
    return await fetch(input, {
      ...fetchInit,
      headers,
      signal: signal ?? AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    }

    throw error;
  }
}
