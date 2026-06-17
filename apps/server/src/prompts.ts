import type { CategoryTip, ConversationMessage, FeedbackReport, FillerOccurrence, PacingRating, Scenario } from "@socialign/shared/types";
import { concisionWithFillerDeduction } from "@socialign/shared/concision";
import { fluencyWithDeliveryAdjustments } from "@socialign/shared/fluency";
import {
  buildClearerAlternative,
  explainUnclearPhrase,
  isWeakFluencyExample,
  normalizeFluencyExample
} from "@socialign/shared/fluency-tips";
import {
  buildGoalNoteFromMissed,
  buildGoalTipsFromMissed,
  inferMissedGoalOutcomes,
  isGenericGoalNote,
  isOverlySpecificBeginnerGoalTip,
  isUnfairFinalTurnGoalTip,
  isVagueGoalSuggestion,
  shouldRebuildGoalTips,
  enrichGoalTipTitles,
  isWarmthCriterion
} from "@socialign/shared/goal";
import {
  buildWarmthNote,
  buildWarmthTips,
  enrichWarmthTips,
  isGenericWarmthNote,
  isVagueWarmthSuggestion
} from "@socialign/shared/warmth";
import { sanitizeFeedbackBulletList, sanitizeFeedbackPerspectiveText } from "@socialign/shared/feedback-perspective";
import { isMisalignedWarmthTip, repairFluencyTip } from "@socialign/shared/tip-alignment";
import {
  countFillerTerms,
  extractFillerOccurrencesFromText,
  normalizeFillerTerm
} from "@socialign/shared/fillers";

export { countFillerTerms, normalizeFillerTerm } from "@socialign/shared/fillers";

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
        "Let the user drive the conversation toward their goal — do not volunteer offers or answers that complete goal steps for them (for example, do not jump in with immediate availability, timing agreements, or solving the favor before they ask). " +
        "Answer what they asked and react to what they said; use follow-up questions when natural, but leave the user to initiate the ask and work out timing or next steps. " +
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
        `Goal: ${scenario.goal}\n\n` +
        `Deterministically detected user filler terms: ${detectedFillers.length ? detectedFillers.join(", ") : "none"} (context-aware; "like" as in "do you like…" is not counted).\n\n` +
        `Transcript:\n${transcript}\n\n` +
        "Return JSON matching this TypeScript shape exactly: " +
        "{ overallScore: number, categories: { goal: { score: number, note: string, tips: { title?: string, suggestion: string, example: string, insteadOf?: string }[] }, warmth: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, fluency: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, concision: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] }, fillerWords: { score: number, note: string, tips: { suggestion: string, example: string, insteadOf?: string }[] } }, detectedFillers: string[], wentWell: string[], couldImprove: string[] }. " +
        "For each category with a score below 10.0, include 1-3 tips explaining what would have earned a higher score in that category. " +
        "Each tip must have suggestion (brief coaching note tied to the transcript) and example (a specific phrase the user could have said instead or in addition). " +
        "When a tip responds to something specific the user said, also include insteadOf: a short exact quote from one user turn in the transcript (trim lightly if needed, but keep the wording faithful). " +
        "Omit insteadOf when the tip is general advice not tied to a particular user line — except for fluency tips, where insteadOf is always required (see below). " +
        "Every tip must fit this scenario's setting and roles and must reference what actually happened in the transcript — never reuse generic examples from unrelated situations such as work handoffs, hotel check-in, or dinner recommendations unless this scenario is about those topics. " +
        `This session is "${scenario.title}" (${scenario.userRole} talking to ${scenario.aiRole}). Goal: ${scenario.goal}. ` +
        "If a category scores 10.0, return an empty tips array for that category. " +
        "Score categories as follows: " +
        "goal = how substantially the user accomplished the scenario goal as a whole; judge the outcome, not whether they followed one exact script or checklist. Different paths can succeed if the goal was meaningfully achieved. " +
        "When goal scores below 10.0, the goal note MUST explain which part of the scenario goal outcome was missing, skipped, or only handled superficially — never write generic notes like 'some parts were left unfinished' or 'too surface-level' without saying exactly what outcome was missing. " +
        "Include at most 2 goal tips when goal is below 10.0. Each tip should describe one missing goal outcome in plain language tied to the transcript — not a hidden procedure or checklist step. Each goal tip must have title (short label for the missing outcome), suggestion (1-2 sentences explaining what part of the goal was not accomplished and why, referencing the transcript), and example (a specific line the user could have said to move toward that outcome in this scenario's setting). Use insteadOf only when the user partially attempted that outcome. Do not include general politeness, gratitude, warmth advice, or bonus behaviors unless the scenario goal explicitly requires them. " +
        "Never penalize the user for not responding after their final turn: if the transcript ends with the other person answering the user's last question, do not write goal tips that ask the user to confirm, agree, or react after that answer. If the user's last turn already asked where to go, when to start, or for the next step, treat that as initiating the closing outcome rather than a miss. " +
        "This session allows only 3 user turns. Do not penalize the user for failing to follow up, react, or close a loop after their final turn when the other person had not yet answered that last question, or when the transcript ends right after the other person replies to the user's last ask. " +
        "If the user is clearly a beginner and asked an open question like what to do first, do not deduct for failing to name a specific technical step they could not reasonably know yet. " +
        "warmth = context-appropriate warmth and connection for this scenario, not maximum friendliness in every case. " +
        "When warmth scores below 10.0, the warmth note MUST explain what tone this specific scenario called for based on the roles, setting, and goal, and what warmth element was missing from the user's delivery — never write generic notes like 'tone could better match what this scenario called for' without naming the expected tone and the gap. " +
        "Include 1-3 warmth tips when warmth is below 10.0. Each warmth tip should state what tone the scenario called for, what was missing, and example (a line that would better match that tone in this setting). " +
        "Only criticize stacked softeners or hedges when the quoted user line clearly contains two or more distinct hedges (for example both 'I was wondering' and 'could you', or 'maybe' plus 'sort of') — one polite phrase such as 'I could use your help' is not stacking. " +
        "fluency = smooth, clear delivery that is easy to follow and well-paced. " +
        "When fluency scores below 10.0, include 1-3 fluency tips. Every fluency tip MUST include insteadOf (exact quote from a user turn), suggestion (1-2 sentences explaining precisely WHY that quoted phrase was unclear, hard to follow, rambling, vague, or awkward — name the specific problem such as buried main point, run-on wording, vague referent, or filler interrupting the sentence; never write generic advice like 'use clearer phrasing' without citing the phrase and the reason), and example (a clearer rewrite for that same moment that keeps the user's full intent — never return a single discourse word like 'Yeah' or 'Okay' alone when the quoted phrase was longer). " +
        "Fluency examples must fit the transcript context: if the other person already offered immediate availability, do not suggest asking them to look at something right now; instead confirm timing or refine when works. Do not call a line filler-heavy unless obvious fillers (um, uh, like, you know) are present or the setup is clearly indirect. Never mention recording, microphones, or the app stopping speech in fluency notes or tips. " +
        "The fluency note must reference a concrete clarity issue from the transcript. Do not write generic fluency notes such as 'clearer phrasing would help' unless you also name what was unclear. " +
        "concision = right-sized responses without unnecessary words, repetition, over-explaining, or filler/disfluency language; this is separate from goal completion. Concision is adjusted separately by filler count after scoring. " +
        "fillerWords = coaching notes and tips for detected filler/disfluency; these are merged into concision for the user-facing score. " +
        "wentWell must contain 2-3 short, specific bullet points about what the user did well in the transcript. " +
        "couldImprove must contain 2-3 short, specific bullet points about what the user could improve next time. " +
        "Write all feedback from the user's perspective using you/your. The transcript labels speakers as User and AI. Never credit the User for asking about the other person's company unless a User line clearly asks what company, role, or work the AI does. Never refer to the User by the name they introduce for themselves when describing the other person's actions — names the User says after 'I'm …' belong to the User, not the AI. Refer to the other person as they/them or by role. " +
        "Scores must be on a 0.0-10.0 scale and use one decimal place, for example 7.4 or 9.1."
    }
  ];
}

export function extractFillerOccurrences(history: ConversationMessage[], contextChars = 50): FillerOccurrence[] {
  const occurrences: FillerOccurrence[] = [];

  for (const message of history) {
    if (message.speaker !== "user") {
      continue;
    }

    occurrences.push(...extractFillerOccurrencesFromText(message.text, contextChars));
  }

  return occurrences;
}

export function fallbackFeedback(scenario: Scenario, history: ConversationMessage[]): FeedbackReport {
  const fillers = detectFillers(history);
  const fillerPenalty = Math.min(2.5, fillers.length * 0.5);
  const tips = buildScenarioFallbackTips(scenario, fillers);

  const fillerOccurrences = extractFillerOccurrences(history);
  const fluencyTips = buildFluencyTipsFromHistory(history);
  const goalMissed = inferMissedGoalOutcomes(scenario, history);
  const goalTips = buildGoalTipsFromMissed(goalMissed, scenario, history);
  const warmthTips = enrichWarmthTips(tips.warmth, scenario, history);
  const { categories, pacingWpm, pacingRating } = applyCategoryAdjustments(
    {
      goal: {
        score: 7.0,
        note: buildGoalNoteFromMissed(goalMissed),
        tips: goalTips
      },
      warmth: {
        score: 7.2,
        note: buildWarmthNote(scenario, history),
        tips: warmthTips
      },
      fluency: {
        score: 7.4,
        note: fluencyTips[0]?.insteadOf
          ? `Some wording was hard to follow on the first listen, especially "${truncateQuoteForNote(fluencyTips[0].insteadOf)}".`
          : "Your ideas came through, but a few phrases were harder to follow than they needed to be.",
        tips: fluencyTips.length ? fluencyTips : tips.fluency
      },
      concision: {
        score: 7.4,
        note: fillers.length
          ? `Keep each turn focused on what moves the conversation forward. Watch for repeated filler terms such as ${fillers.slice(0, 3).join(", ")}.`
          : "Keep each turn focused on what moves the conversation forward without extra repetition.",
        tips: fillers.length ? [...tips.concision, ...tips.fillerWords] : tips.concision
      },
      fillerWords: {
        score: 8.2,
        note: fillers.length
          ? `Watch for repeated filler terms such as ${fillers.slice(0, 3).join(", ")}.`
          : "No obvious filler terms were detected in the transcript.",
        tips: tips.fillerWords
      }
    },
    fillerOccurrences,
    history
  );

  return {
    overallScore: toOneDecimal(7.2 - Math.min(1.2, fillerPenalty / 2)),
    categories,
    detectedFillers: fillers,
    fillerOccurrences,
    pacingWpm,
    pacingRating,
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
    const parsed = coerceFeedbackShape(JSON.parse(cleaned));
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
      const fillerOccurrences = extractFillerOccurrences(history);
      const { categories, pacingWpm, pacingRating } = applyCategoryAdjustments(
        {
          goal: normalizeGoalCategory(parsed.categories.goal, scenario, history),
          warmth: normalizeWarmthCategory(parsed.categories.warmth, scenario, history),
          fluency: normalizeFluencyCategory(parsed.categories.fluency, history),
          concision: normalizeCategory(parsed.categories.concision),
          fillerWords: normalizeCategory(parsed.categories.fillerWords)
        },
        fillerOccurrences,
        history
      );

      const normalized: FeedbackReport = {
        ...parsed,
        overallScore: normalizeScore(parsed.overallScore),
        categories,
        pacingWpm,
        pacingRating,
        wentWell: sanitizeFeedbackBulletList(normalizeBulletList(parsed.wentWell, 3), scenario, history),
        couldImprove: sanitizeFeedbackBulletList(normalizeBulletList(parsed.couldImprove, 3), scenario, history),
        detectedFillers: mergeFillers(
          deterministicFillers,
          Array.isArray(parsed.detectedFillers) ? parsed.detectedFillers : []
        ),
        fillerOccurrences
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

function coerceFeedbackShape(parsed: unknown): FeedbackReport {
  if (!parsed || typeof parsed !== "object") {
    return { overallScore: NaN, categories: {} as FeedbackReport["categories"], wentWell: [], couldImprove: [], detectedFillers: [], fillerOccurrences: [] };
  }

  const record = parsed as Record<string, unknown>;
  const categories = record.categories;
  if (!categories || typeof categories !== "object") {
    return record as unknown as FeedbackReport;
  }

  const categoryRecord = categories as Record<string, unknown>;
  const hoisted: Record<string, unknown> = { ...record };
  let cleanedCategories = { ...categoryRecord };

  for (const key of ["wentWell", "couldImprove", "detectedFillers"] as const) {
    if (!Array.isArray(hoisted[key]) && Array.isArray(cleanedCategories[key])) {
      hoisted[key] = cleanedCategories[key];
      const { [key]: _removed, ...rest } = cleanedCategories;
      cleanedCategories = rest;
    }
  }

  hoisted.categories = cleanedCategories;
  return hoisted as unknown as FeedbackReport;
}

function applyCategoryAdjustments(
  categories: FeedbackReport["categories"],
  fillerOccurrences: FillerOccurrence[],
  history: ConversationMessage[]
): { categories: FeedbackReport["categories"]; pacingWpm: number | null; pacingRating: PacingRating } {
  const { category: fluency, pacingWpm, pacingRating } = fluencyWithDeliveryAdjustments(
    categories.fluency,
    history
  );
  const concision = concisionWithFillerDeduction(
    categories.concision,
    categories.fillerWords,
    fillerOccurrences
  );

  return {
    categories: {
      ...categories,
      fluency,
      concision
    },
    pacingWpm,
    pacingRating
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

function normalizeGoalCategory(
  category: { score?: number; note?: string; tips?: unknown },
  scenario: Scenario,
  history: ConversationMessage[]
) {
  const score = normalizeScore(category.score);
  const missed = inferMissedGoalOutcomes(scenario, history);
  const parsedTips = score >= 10 ? [] : normalizeGoalTips(category.tips, scenario, history);
  let tips: CategoryTip[] = [];
  if (score < 10) {
    if (parsedTips.length > 0) {
      tips = enrichGoalTipTitles(parsedTips, missed);
    } else if (shouldRebuildGoalTips(parsedTips)) {
      tips = buildGoalTipsFromMissed(missed, scenario, history);
    } else {
      tips = enrichGoalTipTitles(parsedTips, missed);
    }
  }

  if (score < 10 && tips.length === 0) {
    tips = buildGoalTipsFromMissed(missed, scenario, history);
  }

  let note = typeof category.note === "string" && category.note.trim() ? category.note.trim() : "No note provided.";
  if (score < 10 && isGenericGoalNote(note)) {
    note = buildGoalNoteFromMissed(missed);
  }
  note = sanitizeFeedbackPerspectiveText(note, scenario, history);

  return {
    score,
    note,
    tips
  };
}

function normalizeGoalTips(tips: unknown, scenario: Scenario, history: ConversationMessage[]) {
  return normalizeCategoryTips(tips)
    .filter((tip) => Boolean(tip.suggestion) && Boolean(tip.example))
    .filter((tip) => !isWarmthCriterion(tip.title ?? tip.suggestion))
    .filter((tip) => !isUnfairFinalTurnGoalTip(tip, history))
    .filter((tip) => !isOverlySpecificBeginnerGoalTip(tip, history))
    .filter((tip) => Boolean(tip.title) || Boolean(tip.insteadOf) || !isVagueGoalSuggestion(tip.suggestion, scenario))
    .slice(0, 2);
}

function normalizeWarmthCategory(
  category: { score?: number; note?: string; tips?: unknown },
  scenario: Scenario,
  history: ConversationMessage[]
) {
  const score = normalizeScore(category.score);
  let tips: CategoryTip[] = score >= 10 ? [] : normalizeWarmthTips(category.tips, scenario);

  if (score < 10 && tips.length === 0) {
    tips = buildWarmthTips(scenario, history);
  } else if (score < 10) {
    tips = enrichWarmthTips(tips, scenario, history);
  }

  let note = typeof category.note === "string" && category.note.trim() ? category.note.trim() : "No note provided.";
  if (score < 10 && isGenericWarmthNote(note)) {
    note = buildWarmthNote(scenario, history);
  }
  note = sanitizeFeedbackPerspectiveText(note, scenario, history);

  return {
    score,
    note,
    tips
  };
}

function normalizeWarmthTips(tips: unknown, scenario: Scenario) {
  return normalizeCategoryTips(tips)
    .filter((tip) => Boolean(tip.suggestion) && Boolean(tip.example))
    .filter((tip) => !isVagueWarmthSuggestion(tip.suggestion, scenario))
    .filter((tip) => !isMisalignedWarmthTip(tip.suggestion, tip.insteadOf));
}

function normalizeFluencyCategory(
  category: { score?: number; note?: string; tips?: unknown },
  history: ConversationMessage[]
) {
  const score = normalizeScore(category.score);
  const rawTips = score >= 10 ? [] : normalizeCategoryTips(category.tips);
  let tips: CategoryTip[] = score >= 10 ? [] : normalizeFluencyTips(category.tips, history);

  if (score < 10 && tips.length === 0 && (isGenericFluencyNote(category.note ?? "") || rawTips.length > 0)) {
    tips = buildFluencyTipsFromHistory(history);
  }

  let note = typeof category.note === "string" && category.note.trim() ? category.note.trim() : "No note provided.";
  if (score < 10 && isGenericFluencyNote(note) && tips[0]?.insteadOf) {
    note = `Some wording was hard to follow on the first listen, especially "${truncateQuoteForNote(tips[0].insteadOf)}".`;
  }

  return {
    score,
    note,
    tips
  };
}

function normalizeFluencyTips(tips: unknown, history: ConversationMessage[]) {
  return normalizeCategoryTips(tips)
    .filter((tip) => Boolean(tip.insteadOf) && Boolean(tip.example) && Boolean(tip.suggestion))
    .filter((tip) => quoteAppearsInUserTranscript(tip.insteadOf!, history))
    .filter((tip) => !isVagueFluencySuggestion(tip.suggestion, tip.insteadOf))
    .map((tip) => {
      let example = tip.example;

      if (tip.insteadOf && isWeakFluencyExample(example, tip.insteadOf)) {
        example = buildClearerAlternative(tip.insteadOf);
      } else {
        example = normalizeFluencyExample(example);
      }

      return repairFluencyTip(
        {
          ...tip,
          example,
          suggestion:
            tip.insteadOf && /filler words/i.test(tip.suggestion) && !/["“]/.test(tip.suggestion)
              ? explainUnclearPhrase(tip.insteadOf)
              : tip.suggestion
        },
        history
      );
    })
    .filter((tip): tip is CategoryTip => Boolean(tip))
    .filter((tip) => {
      const insteadOf = tip.insteadOf;
      if (!insteadOf) {
        return false;
      }
      return !isWeakFluencyExample(tip.example, insteadOf);
    });
}

function isGenericFluencyNote(note: string) {
  return /clearer phrasing|smoother pacing|would help|easier to follow/i.test(note) && !/["“]/.test(note);
}

function isVagueFluencySuggestion(suggestion: string, insteadOf?: string) {
  if (!insteadOf) {
    return true;
  }

  const trimmed = suggestion.trim();
  if (!trimmed) {
    return true;
  }

  return (
    /^(use |try |be |need |work on |aim for )?(clearer|more clear|better) phrasing/i.test(trimmed) ||
    /^your phrasing (could|should) be clearer/i.test(trimmed) ||
    (/clearer phrasing/i.test(trimmed) && trimmed.length < 90) ||
    /\brecorder\b/i.test(trimmed)
  );
}

function quoteAppearsInUserTranscript(quote: string, history: ConversationMessage[]) {
  const normalizedQuote = normalizeTranscriptQuote(quote);
  if (!normalizedQuote) {
    return false;
  }

  return history.some(
    (message) =>
      message.speaker === "user" && normalizeTranscriptQuote(message.text).includes(normalizedQuote)
  );
}

function normalizeTranscriptQuote(text: string) {
  return text
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateQuoteForNote(quote: string, maxLength = 72) {
  const trimmed = quote.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

function buildFluencyTipsFromHistory(history: ConversationMessage[]): CategoryTip[] {
  const userTurns = history.filter((message) => message.speaker === "user" && message.text.trim());
  if (userTurns.length === 0) {
    return [];
  }

  const turn = userTurns.reduce((longest, current) =>
    scoreFluencyCandidate(current.text) > scoreFluencyCandidate(longest.text) ? current : longest
  );
  const quote = turn.text.trim();
  const suggestion = explainUnclearPhrase(quote);
  const example = buildClearerAlternative(quote);

  return [
    {
      insteadOf: quote,
      suggestion,
      example
    }
  ];
}

function scoreFluencyCandidate(text: string) {
  const trimmed = text.trim();
  const words = trimmed.split(/\s+/).length;
  const fillerCount = countFillerTerms(trimmed).length;
  const clauseCount = trimmed.split(/,|;|—|-/).length;
  let score = words + fillerCount * 4 + clauseCount * 2;

  if (!/[.!?]$/.test(trimmed) && words > 10) {
    score += 6;
  }

  return score;
}

function normalizeCategoryTips(tips: unknown) {
  if (!Array.isArray(tips)) {
    return [];
  }

  return tips
    .filter(
      (tip): tip is { title?: string; suggestion?: string; example?: string; insteadOf?: string } =>
        Boolean(tip) && typeof tip === "object" && ("suggestion" in tip || "example" in tip)
    )
    .map((tip) => ({
      title: typeof tip.title === "string" && tip.title.trim() ? tip.title.trim() : undefined,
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
