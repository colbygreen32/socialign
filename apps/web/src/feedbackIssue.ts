import { authFetch } from "./auth/api";
import type { CreateFeedbackIssueRequest, CreateFeedbackIssueResponse } from "@socialign/shared/types";

async function readApiError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "The server returned an error.";
  } catch {
    return "The server returned an error.";
  }
}

export async function submitFeedbackIssue(input: CreateFeedbackIssueRequest) {
  const response = await authFetch("/api/feedback-issues", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  return (await response.json()) as CreateFeedbackIssueResponse;
}
