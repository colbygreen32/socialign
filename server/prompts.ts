import type { CategoryTip, ConversationMessage, FeedbackReport, FillerOccurrence, Scenario } from "../shared/types";
import { fluencyWithFillerDeduction } from "../shared/fluency";

const FILLER_REGEX =
  /\b(u+m+|u+h+|e+r+m*|a+h+|h+m+|m+h+m+|like|you know|sort of|kind of|basically|actually|literally|i guess)\b/gi;

export const MAX_USER_TURNS = 3;

export function buildRolePlayPrompt(
  scenario: Scenario,
  history: ConversationMessage[],
  latestTranscript: string,
  nextTurnIndex: number
) {
  const transcript = [...history, { speaker: "user", text: latestTranscript }]
    .map((message) => `${message.speaker === "user" ? "User" : "AI"}: ${message.text}`)
    .join("\n");

  return [
    {
      role: "system" as const,
      content:
        `You are role-playing as the ${scenario.aiRole}. The user is playing ${scenario.userRole}. ` +
        "Only speak as yourself in first person. Never speak from the user's perspective, repeat the user's lines, or take over the user's role. " +
        "Stay in character for the entire conversation—do not switch roles mid-conversation. " +
        "Respond naturally in 1-3 sentences. Be realistic, warm, and conversational. " +
        "Do not coach the user yet. Do not break character."
    },
    {
      role: "user" as const,
      content:
        `Scenario: ${scenario.title}\n` +
        `Setting: ${scenario.setting}\n` +
        `User role: ${scenario.userRole}\n` +
        `Your role: ${scenario.aiRole}\n` +
        `User goal: ${scenario.goal}\n` +
        `Turn ${nextTurnIndex} of ${MAX_USER_TURNS}.\n\n` +
        `Conversation so far:\n${transcript}\n\n` +
        `Reply as the ${scenario.aiRole} now.`
    }
  ];
}

export function buildFeedbackPrompt(scenario: Scenario, history: ConversationMessage[]) {
  const transcript = history
    .map((message) => `${message.speaker === "user" ? "User" : "AI"}: ${message.text}`)
    .join("\n");
  const detectedFillers = detectFillers(history);

  return [
    {
      role: "system" as const,
      content:
        "You are a communication coach. Return only valid JSON with no Markdown. Score generously but honestly."
    },
    {
      role: "user" as const,
      content:
        `Scenario: ${scenario.title}\n` +
        `Setting: ${scenario.setting}\n` +
        `Goal: ${scenario.goal}\n` +
        `Success criteria: ${scenario.successCriteria.join("; ")}\n\n` +
        `Deterministically detected user filler terms: ${detectedFillers.length ? detectedFillers.join(", ") : "none"}\n\n` +
        `Transcript:\n${transcript}\n\n` +
        "Return JSON matching this TypeScript shape exactly: " +
        "{ overallScore: number, categories: { goal: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, warmth: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, fluency: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, concision: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, fillerWords: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] } }, detectedFillers: string[], wentWell: string[], couldImprove: string[] }. " +
        "For each category with a score below 10.0, include 1-3 tips explaining what would have earned a higher score in that category. " +
        "Each tip must have suggestion (brief coaching note tied to the transcript) and example (a specific phrase the user could have said instead or in addition). " +
        "When a tip responds to something specific the user said, also include insteadOf: a short exact quote from one user turn in the transcript (trim lightly if needed, but keep the wording faithful). " +
        "Omit insteadOf when the tip is general advice not tied to a particular user line. " +
        "Every tip must fit this scenario's setting and roles and must reference what actually happened in the transcript — never reuse generic examples from unrelated situations such as work handoffs, hotel check-in, or dinner recommendations unless this scenario is about those topics. " +
        `This session is "${scenario.title}" (${scenario.userRole} talking to ${scenario.aiRole}). Goal: ${scenario.goal}. ` +
        "If a category scores 10.0, return an empty tips array for that category. " +
        "Score categories as follows: " +
        "goal = how fully the user accomplished the scenario goal and success criteria; penalize surface-level or incomplete answers that leave key parts unfinished. " +
        "warmth = context-appropriate warmth and connection for this scenario, not maximum friendliness in every case. " +
        "fluency = smooth, clear delivery that is easy to follow and well-paced, including limited filler and disfluency language; use the deterministic filler list when judging fluency impact. " +
        "concision = right-sized responses without unnecessary words, repetition, or over-explaining; this is separate from goal completion. " +
        "fillerWords = coaching notes and tips for detected filler/disfluency; fluency is adjusted separately by filler count after scoring. " +
        "wentWell must contain 2-3 short, specific bullet points about what the user did well in the transcript. " +
        "couldImprove must contain 2-3 short, specific bullet points about what the user could improve next time. " +
        "Scores must be on a 0.0-10.0 scale and use one decimal place, for example 7.4 or 9.1."
    }
  ];
}

export function countFillerTerms(text: string) {
  const matches = text.match(new RegExp(FILLER_REGEX.source, "gi"));

  return (matches ?? []).map(normalizeFillerTerm);
}

export function extractFillerOccurrences(history: ConversationMessage[], contextChars = 50): FillerOccurrence[] {
  const occurrences: FillerOccurrence[] = [];

  for (const message of history) {
    if (message.speaker !== "user") {
      continue;
    }

    const text = message.text;
    const regex = new RegExp(FILLER_REGEX.source, "gi");

    for (const match of text.matchAll(regex)) {
      const filler = match[0];
      const start = match.index ?? 0;
      const end = start + filler.length;
      const beforeStart = Math.max(0, start - contextChars);
      const afterEnd = Math.min(text.length, end + contextChars);

      let before = text.slice(beforeStart, start);
      let after = text.slice(end, afterEnd);

      if (beforeStart > 0) {
        before = `…${before.trimStart()}`;
      }
      if (afterEnd < text.length) {
        after = `${after.trimEnd()}…`;
      }

      occurrences.push({
        term: normalizeFillerTerm(filler),
        before,
        filler,
        after
      });
    }
  }

  return occurrences;
}

export function fallbackFeedback(scenario: Scenario, history: ConversationMessage[]): FeedbackReport {
  const fillers = detectFillers(history);
  const fillerPenalty = Math.min(2.5, fillers.length * 0.5);
  const tips = buildScenarioFallbackTips(scenario, fillers);

  const fillerOccurrences = extractFillerOccurrences(history);

  return {
    overallScore: toOneDecimal(7.2 - Math.min(1.2, fillerPenalty / 2)),
    categories: mergeFluencyWithFillerWords(
      {
        goal: {
          score: 7.0,
          note: "Some parts of the scenario goal were addressed, but important pieces were left unfinished or too surface-level.",
          tips: tips.goal
        },
        warmth: {
          score: 7.2,
          note: "There was some connection, but the tone could better match what this scenario called for.",
          tips: tips.warmth
        },
        fluency: {
          score: 7.4,
          note: "Your ideas came through, but smoother pacing and clearer phrasing would help.",
          tips: tips.fluency
        },
        concision: {
          score: 7.4,
          note: "Keep each turn focused on what moves the conversation forward without extra repetition.",
          tips: tips.concision
        },
        fillerWords: {
          score: 8.2,
          note: fillers.length
            ? `Watch for repeated filler terms such as ${fillers.slice(0, 3).join(", ")}.`
            : "No obvious filler terms were detected in the transcript.",
          tips: tips.fillerWords
        }
      },
      fillerOccurrences
    ),
    detectedFillers: fillers,
    fillerOccurrences,
    wentWell: tips.wentWell,
    couldImprove: tips.couldImprove
  };
}

function buildScenarioFallbackTips(scenario: Scenario, fillers: string[]) {
  const byScenario: Record<string, ScenarioFallbackTips> = {
    "coffee-shop-chat": {
      goal: [
        {
          suggestion: "Place your order clearly and ask one friendly question before the exchange ends.",
          example: "Could I get a medium drip coffee, and how has your morning been?"
        }
      ],
      warmth: [
        {
          suggestion: "Add a brief friendly beat before or after your request.",
          example: "Thanks — it looks calm in here today."
        }
      ],
      fluency: [
        {
          suggestion: "Keep your order and question in one smooth turn.",
          example: "Hi, could I get a latte with oat milk, please?"
        }
      ],
      concision: [
        {
          suggestion: "Keep the order simple and leave room for a quick follow-up.",
          example: "Could I get a black coffee to go?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "Could I get a medium coffee, please?"
            }
          ]
        : [],
      wentWell: [
        "You responded naturally and kept the exchange moving.",
        "Your main point came through clearly enough to follow."
      ],
      couldImprove: [
        "Make your request explicit early in the turn.",
        "Ask one friendly follow-up before the conversation ends."
      ]
    },
    "library-help-desk": {
      goal: [
        {
          suggestion: "Describe what you're looking for and ask for a recommendation before the conversation ends.",
          example: "I'm looking for a beginner-friendly book on urban planning — do you have one you'd recommend?"
        }
      ],
      warmth: [
        {
          suggestion: "Acknowledge the librarian's help before moving to the next question.",
          example: "Thanks — that's really helpful."
        }
      ],
      fluency: [
        {
          suggestion: "State your topic and level in one clear turn.",
          example: "Hi, I'm trying to find a good intro book on climate policy."
        }
      ],
      concision: [
        {
          suggestion: "Give the topic and one detail, then let the librarian respond.",
          example: "I'm looking for something on local history — maybe a short read."
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "I'm looking for a book on creative writing for beginners."
            }
          ]
        : [],
      wentWell: [
        "You approached the help desk naturally.",
        "Your request came through clearly enough to follow."
      ],
      couldImprove: [
        "Explain what you're looking for with a bit more detail.",
        "Ask for a specific recommendation or next step before wrapping up."
      ]
    },
    "uber-small-talk": {
      goal: [
        {
          suggestion: "Ask an open-ended question to learn something specific about the driver's life, interests, or day.",
          example: "What's the most interesting ride you've had this week?"
        }
      ],
      warmth: [
        {
          suggestion: "Respond to something the driver shared before moving to a new topic.",
          example: "That sounds like a long day — I appreciate you making the drive easy."
        }
      ],
      fluency: [
        {
          suggestion: "Use one relaxed comment or question per turn so the chat stays easy to follow.",
          example: "Have you been driving around the city for long?"
        }
      ],
      concision: [
        {
          suggestion: "Share a little, then ask one question instead of stacking several at once.",
          example: "I just came from a meeting downtown — do you drive this route often?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "What do you like most about driving around the city?"
            }
          ]
        : [],
      wentWell: [
        "You kept the conversation going naturally.",
        "You sounded approachable during the ride."
      ],
      couldImprove: [
        "Ask one open-ended question about the driver's day or interests.",
        "Follow up on a detail the driver gives before the conversation ends."
      ]
    },
    "hotel-check-in": {
      goal: [
        {
          suggestion: "Confirm check-in details and ask for one local recommendation before wrapping up.",
          example: "I'm checking in under Green — any good dinner spots nearby?"
        }
      ],
      warmth: [
        {
          suggestion: "Acknowledge the clerk's help before moving to the next request.",
          example: "Thanks for getting me checked in so quickly."
        }
      ],
      fluency: [
        {
          suggestion: "State your name and request in one clear turn.",
          example: "I'm checking in under Colby Green for two nights."
        }
      ],
      concision: [
        {
          suggestion: "Give the key details first, then ask one question.",
          example: "Green, two nights — and is there a place you'd recommend for dinner?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "I'm checking in under Green for two nights."
            }
          ]
        : [],
      wentWell: [
        "You responded naturally during check-in.",
        "The exchange stayed polite and easy to follow."
      ],
      couldImprove: [
        "Confirm the reservation details clearly.",
        "Ask one question about the stay or the area before finishing."
      ]
    },
    "coworker-favor": {
      goal: [
        {
          suggestion: "State the specific favor and why it matters, then agree on a next step.",
          example: "Could you take a quick look at the slide deck before 3? I'm stuck on the risk section."
        }
      ],
      warmth: [
        {
          suggestion: "Acknowledge their time before making the ask.",
          example: "I know you're heading into meetings — do you have two minutes?"
        }
      ],
      fluency: [
        {
          suggestion: "Lead with the ask, then add only the context they need.",
          example: "I need your eyes on one section of the deck before this afternoon's review."
        }
      ],
      concision: [
        {
          suggestion: "Trim repeated setup and get to the request sooner.",
          example: "Could we flag risks earlier on the next handoff?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "Could you help me with one part of the deck before 3?"
            }
          ]
        : [],
      wentWell: [
        "You approached the conversation directly.",
        "Your request came through clearly enough to follow."
      ],
      couldImprove: [
        "Make the specific ask explicit before the conversation ends.",
        "Confirm when or how they can help."
      ]
    },
    "conference-networking": {
      goal: [
        {
          suggestion: "Introduce yourself and leave with one natural reason to stay in touch.",
          example: "I'm Colby — I work on product ops. What brought you to this session?"
        }
      ],
      warmth: [
        {
          suggestion: "Build on something they shared before pivoting to your pitch.",
          example: "That teamwork angle is interesting — we run into the same issue on my team."
        }
      ],
      fluency: [
        {
          suggestion: "Keep your introduction and first question in one smooth turn.",
          example: "I'm Colby from Acme — what did you think of the panel?"
        }
      ],
      concision: [
        {
          suggestion: "Share one detail about yourself, then ask one open question.",
          example: "I'm here for the ops track — what company are you with?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "What brought you to the conference this year?"
            }
          ]
        : [],
      wentWell: [
        "You kept the conversation going naturally.",
        "You sounded approachable during the exchange."
      ],
      couldImprove: [
        "Share a brief introduction and one reason you're at the event.",
        "Find one follow-up thread before the conversation ends."
      ]
    }
  };

  return (
    byScenario[scenario.id] ?? {
      goal: [
        {
          suggestion: "Close the loop on the scenario goal before the conversation ends.",
          example: `One more thing before we finish — could you help me with ${scenario.goal.charAt(0).toLowerCase()}${scenario.goal.slice(1)}`
        }
      ],
      warmth: [
        {
          suggestion: "Acknowledge the other person before moving to the next point.",
          example: "That makes sense — I appreciate you explaining that."
        }
      ],
      fluency: [
        {
          suggestion: "Use one clear sentence per idea so each turn is easier to follow.",
          example: "I wanted to ask about one thing before we move on."
        }
      ],
      concision: [
        {
          suggestion: "Trim repeated setup and get to the point sooner.",
          example: "Could we talk through the main thing I came for?"
        }
      ],
      fillerWords: fillers.length
        ? [
            {
              suggestion: "Pause briefly instead of filling the space with filler words.",
              example: "I wanted to ask about one part of this conversation."
            }
          ]
        : [],
      wentWell: [
        "You responded naturally and kept the exchange moving.",
        "Your main point came through clearly enough to follow."
      ],
      couldImprove: [
        "Tie your next turn more directly to the scenario goal.",
        "Add one follow-up that shows you heard what the other person said."
      ]
    }
  );
}

interface ScenarioFallbackTips {
  goal: CategoryTip[];
  warmth: CategoryTip[];
  fluency: CategoryTip[];
  concision: CategoryTip[];
  fillerWords: CategoryTip[];
  wentWell: string[];
  couldImprove: string[];
}

export function parseFeedbackJson(raw: string, history: ConversationMessage[], scenario: Scenario): FeedbackReport {
  const deterministicFillers = detectFillers(history);
  const cleaned = stripJsonMarkdown(raw);

  if (!cleaned) {
    console.warn(`[feedback] Using fallback for "${scenario.id}": empty model response`);
    return fallbackFeedback(scenario, history);
  }

  try {
    const parsed = JSON.parse(cleaned) as FeedbackReport;
    if (
      typeof parsed.overallScore === "number" &&
      parsed.categories?.goal &&
      parsed.categories?.warmth &&
      parsed.categories?.fluency &&
      parsed.categories?.concision &&
      parsed.categories?.fillerWords &&
      Array.isArray(parsed.wentWell) &&
      Array.isArray(parsed.couldImprove)
    ) {
      const normalized: FeedbackReport = {
        ...parsed,
        overallScore: normalizeScore(parsed.overallScore),
        categories: mergeFluencyWithFillerWords(
          {
            goal: normalizeCategory(parsed.categories.goal),
            warmth: normalizeCategory(parsed.categories.warmth),
            fluency: normalizeCategory(parsed.categories.fluency),
            concision: normalizeCategory(parsed.categories.concision),
            fillerWords: normalizeCategory(parsed.categories.fillerWords)
          },
          extractFillerOccurrences(history)
        ),
        wentWell: normalizeBulletList(parsed.wentWell, 3),
        couldImprove: normalizeBulletList(parsed.couldImprove, 3),
        detectedFillers: mergeFillers(
          deterministicFillers,
          Array.isArray(parsed.detectedFillers) ? parsed.detectedFillers : []
        ),
        fillerOccurrences: extractFillerOccurrences(history)
      };

      while (normalized.wentWell.length < 2) {
        normalized.wentWell.push("You stayed engaged and kept the conversation going.");
      }

      while (normalized.couldImprove.length < 2) {
        normalized.couldImprove.push("Keep practicing with one clear goal for each response.");
      }

      return normalized;
    }
  } catch {
    console.warn(`[feedback] Using fallback for "${scenario.id}": invalid JSON`);
    return fallbackFeedback(scenario, history);
  }

  console.warn(`[feedback] Using fallback for "${scenario.id}": missing required fields`);
  return fallbackFeedback(scenario, history);
}

function mergeFluencyWithFillerWords(
  categories: FeedbackReport["categories"],
  fillerOccurrences: FillerOccurrence[]
): FeedbackReport["categories"] {
  return {
    ...categories,
    fluency: fluencyWithFillerDeduction(categories.fluency, categories.fillerWords, fillerOccurrences)
  };
}

function stripJsonMarkdown(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);

  return (fenced?.[1] ?? trimmed).trim();
}

export function detectFillers(history: ConversationMessage[]) {
  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text)
    .join(" ");

  return [...new Set(countFillerTerms(userText))];
}

function mergeFillers(...fillerGroups: string[][]) {
  return [...new Set(fillerGroups.flat().map(normalizeFillerTerm).filter(Boolean))];
}

function normalizeFillerTerm(term: string) {
  const normalized = term.toLowerCase().trim();
  if (/^u+m+$/.test(normalized)) {
    return "um";
  }
  if (/^u+h+$/.test(normalized)) {
    return "uh";
  }
  if (/^a+h+$/.test(normalized)) {
    return "ah";
  }
  if (/^e+r+m*$/.test(normalized)) {
    return "erm";
  }
  if (/^h+m+$/.test(normalized) || /^m+h+m+$/.test(normalized)) {
    return "hm";
  }

  return normalized;
}

function normalizeBulletList(items: unknown, maxItems: number) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxItems);
}

function normalizeCategory(category: { score?: number; note?: string; tips?: unknown }) {
  const score = normalizeScore(category.score);
  return {
    score,
    note: typeof category.note === "string" && category.note.trim() ? category.note : "No note provided.",
    tips: score >= 10 ? [] : normalizeCategoryTips(category.tips)
  };
}

function normalizeCategoryTips(tips: unknown) {
  if (!Array.isArray(tips)) {
    return [];
  }

  return tips
    .filter(
      (tip): tip is { suggestion?: string; example?: string; insteadOf?: string } =>
        Boolean(tip) && typeof tip === "object" && ("suggestion" in tip || "example" in tip)
    )
    .map((tip) => ({
      suggestion: typeof tip.suggestion === "string" && tip.suggestion.trim() ? tip.suggestion.trim() : "",
      example: typeof tip.example === "string" && tip.example.trim() ? tip.example.trim() : "",
      insteadOf: typeof tip.insteadOf === "string" && tip.insteadOf.trim() ? tip.insteadOf.trim() : undefined
    }))
    .filter((tip) => tip.suggestion || tip.example)
    .slice(0, 3);
}

function normalizeScore(score: unknown) {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return 0;
  }

  const scoreOnTenPointScale = score > 10 ? score / 10 : score;
  return toOneDecimal(Math.min(10, Math.max(0, scoreOnTenPointScale)));
}

function toOneDecimal(score: number) {
  return Math.round(score * 10) / 10;
}
