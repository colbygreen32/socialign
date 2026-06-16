import type { ConversationMessage, Scenario } from "./types";

const SELF_NAME_PATTERNS = [
  /\bI.m\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/i,
  /\bI am\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/i,
  /\bmy name is\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/i
];

export function extractUserSpokenNames(history: ConversationMessage[]) {
  const names = new Set<string>();

  for (const message of history) {
    if (message.speaker !== "user") {
      continue;
    }

    for (const pattern of SELF_NAME_PATTERNS) {
      const match = message.text.match(pattern);
      const name = match?.[1]?.trim();
      if (name) {
        names.add(name);
        names.add(name.split(/\s+/)[0] ?? name);
      }
    }
  }

  return [...names];
}

function otherPersonReference(text: string, userName: string) {
  const firstName = userName.split(/\s+/)[0] ?? userName;
  const patterns = [
    new RegExp(`\\bwhat\\s+${firstName}\\s+shared\\b`, "i"),
    new RegExp(`\\b${firstName}\\s+shared\\b`, "i"),
    new RegExp(`\\bbuilt on what\\s+${firstName}\\b`, "i"),
    new RegExp(`\\basking about\\s+${firstName}(?:'s|\\s+)`, "i"),
    new RegExp(`\\binterest in\\s+${firstName}(?:'s|\\s+)`, "i"),
    new RegExp(`\\b${firstName}(?:'s|\\s+)company\\b`, "i"),
    new RegExp(`\\bdetail about\\s+${firstName}\\b`, "i")
  ];

  return patterns.some((pattern) => pattern.test(text));
}

export function sanitizeFeedbackPerspectiveText(
  text: string,
  scenario: Scenario,
  history: ConversationMessage[]
) {
  let sanitized = text.trim();
  if (!sanitized) {
    return sanitized;
  }

  for (const userName of extractUserSpokenNames(history)) {
    if (!otherPersonReference(sanitized, userName)) {
      continue;
    }

    const firstName = userName.split(/\s+/)[0] ?? userName;
    sanitized = sanitized
      .replace(new RegExp(`\\bwhat\\s+${firstName}\\s+shared\\b`, "gi"), "what they shared")
      .replace(new RegExp(`\\b${firstName}\\s+shared\\b`, "gi"), "they shared")
      .replace(new RegExp(`\\bbuilt on what\\s+${firstName}\\b`, "gi"), "built on what they")
      .replace(new RegExp(`\\babout\\s+${firstName}(?:'s|\\s+)company\\b`, "gi"), "about their company")
      .replace(new RegExp(`\\binterest in\\s+${firstName}(?:'s|\\s+)`, "gi"), "interest in their ")
      .replace(new RegExp(`\\bdetail about\\s+${firstName}\\b`, "gi"), "detail about them")
      .replace(new RegExp(`\\b${firstName}(?:'s|\\s+)company\\b`, "gi"), "their company")
      .replace(new RegExp(`\\bone specific detail about\\s+${firstName}\\b`, "gi"), "one specific detail about them")
      .replace(/\basking about his company\b/gi, "asking about their company")
      .replace(/\basking about her company\b/gi, "asking about their company");
  }

  sanitized = sanitized.replace(
    /\basked about (?:their|his|her) company\b/gi,
    (match, offset, source) => {
      if (userAskedAboutOtherPersonWork(history)) {
        return match;
      }

      return "responded when they shared about their work";
    }
  );

  if (/\bColby\b/i.test(sanitized) && extractUserSpokenNames(history).some((name) => /colby/i.test(name))) {
    sanitized = sanitized.replace(/\bColby\b/g, "they");
  }

  sanitized = sanitized.replace(/\bthe AI\b/gi, scenario.aiRole.toLowerCase());
  sanitized = sanitized.replace(/\bAI's\b/gi, "their");

  return sanitized.replace(/\s+/g, " ").trim();
}

function userAskedAboutOtherPersonWork(history: ConversationMessage[]) {
  return history.some(
    (message) =>
      message.speaker === "user" &&
      /\b(what company|what do you do|where do you work|what(?:'s| is) your (?:company|role|team)|tell me about your (?:company|work|role))\b/i.test(
        message.text
      )
  );
}

export function sanitizeFeedbackBulletList(
  items: string[],
  scenario: Scenario,
  history: ConversationMessage[]
) {
  return items.map((item) => sanitizeFeedbackPerspectiveText(item, scenario, history));
}
