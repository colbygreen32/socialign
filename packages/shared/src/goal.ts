import type { CategoryTip, ConversationMessage, Scenario } from "./types";

const STOP_WORDS = new Set([
  "about",
  "after",
  "also",
  "and",
  "are",
  "ask",
  "asked",
  "asks",
  "before",
  "brief",
  "clear",
  "clearly",
  "find",
  "friendly",
  "from",
  "goal",
  "greeting",
  "help",
  "into",
  "keep",
  "keeps",
  "leave",
  "leaves",
  "left",
  "like",
  "listens",
  "makes",
  "more",
  "natural",
  "naturally",
  "next",
  "one",
  "only",
  "open",
  "opens",
  "over",
  "question",
  "relaxed",
  "request",
  "respond",
  "responds",
  "share",
  "shares",
  "simple",
  "step",
  "that",
  "the",
  "their",
  "them",
  "then",
  "this",
  "turn",
  "what",
  "when",
  "with",
  "without",
  "your"
]);

const MAX_GOAL_TIPS = 2;

export function isWarmthCriterion(text: string) {
  const lower = text.toLowerCase();

  if (/\bask(s|ed|ing)?\b.*\bfriendly question\b/i.test(lower) || /\bone friendly question\b/i.test(lower)) {
    return false;
  }

  return (
    /\b(thank|thanks|thank you|grateful|appreciate|appreciation)\b/i.test(lower) ||
    (/\bpolite(ly)?\b/i.test(lower) &&
      /\b(before ending|when ending|wrap up|wrapping up|closing|end the|ending the)\b/i.test(lower)) ||
    /\b(warm|warmth|rapport|connection)\b/i.test(lower) ||
    /\bfriendly tone\b/i.test(lower)
  );
}

export function goalOutcomePhrases(goal: string) {
  return goal
    .replace(/\.$/, "")
    .trim()
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 8);
}

function extractOutcomeKeywords(outcome: string) {
  return outcome
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 4 && !STOP_WORDS.has(word));
}

export function outcomeTitle(outcome: string) {
  const cleaned = outcome.replace(/\.$/, "").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function lastUserMessage(history: ConversationMessage[]) {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index];
    if (message.speaker === "user") {
      return message;
    }
  }

  return undefined;
}

export function sessionEndedAfterAiReplyToLastUser(history: ConversationMessage[]) {
  if (history.length < 2) {
    return false;
  }

  const lastMessage = history[history.length - 1];
  if (lastMessage.speaker !== "ai") {
    return false;
  }

  return history.some((message) => message.speaker === "user");
}

export function lastUserTurnSeeksSetupOrTiming(text: string) {
  const lower = text.toLowerCase();

  return (
    /\b(where should|where do i|where to go|when are we|when do we|when should|what time|ready to get started|first instruction|wait for)\b/.test(
      lower
    ) || (text.includes("?") && /\b(where|when|what time|how do i start)\b/.test(lower))
  );
}

export function isReactiveConfirmationOutcome(outcome: string) {
  return /\b(confirm|agree on|aligned before|before starting|next step before)\b/i.test(outcome);
}

export function shouldExcuseMissedOutcomeOnFinalTurn(outcome: string, history: ConversationMessage[]) {
  if (!sessionEndedAfterAiReplyToLastUser(history)) {
    return false;
  }

  const lastUser = lastUserMessage(history);
  if (!lastUser || !isReactiveConfirmationOutcome(outcome)) {
    return false;
  }

  return lastUserTurnSeeksSetupOrTiming(lastUser.text);
}

export function isUnfairFinalTurnGoalTip(tip: CategoryTip, history: ConversationMessage[]) {
  if (!sessionEndedAfterAiReplyToLastUser(history)) {
    return false;
  }

  const lastUser = lastUserMessage(history);
  if (!lastUser) {
    return false;
  }

  const suggestion = (tip.suggestion ?? "").toLowerCase();
  const title = (tip.title ?? "").toLowerCase();
  const expectsPostAnswerAction =
    /after .{0,40} answered/i.test(suggestion) ||
    /after (the |they |your )?(instructor|coworker|barista|librarian|driver|clerk|tailor|pharmacist|vendor)/i.test(
      suggestion
    ) ||
    /you could have confirmed/i.test(suggestion) ||
    /before starting.{0,40}confirm/i.test(suggestion) ||
    /follow up on their answer/i.test(suggestion) ||
    /close the .{0,24} loop/i.test(suggestion) ||
    /react to their answer/i.test(suggestion) ||
    /transcript ends before you follow up/i.test(suggestion) ||
    /narrowing question would complete/i.test(suggestion) ||
    (/confirm/i.test(title) && /after|answered|before starting|fully aligned/i.test(suggestion));

  if (!expectsPostAnswerAction) {
    return false;
  }

  const insteadOf = tip.insteadOf;
  const quotedLastTurn =
    Boolean(insteadOf) &&
    lastUser.text.toLowerCase().includes((insteadOf ?? "").trim().toLowerCase().slice(0, 24));

  const asksForImpossibleFinalFollowUp =
    /follow up on their answer|transcript ends before you follow up|close the .{0,24} loop|react to their answer|narrowing question would complete/i.test(
      suggestion
    );

  return (
    lastUserTurnSeeksSetupOrTiming(lastUser.text) ||
    quotedLastTurn ||
    asksForImpossibleFinalFollowUp
  );
}

export function userPresentedAsBeginner(history: ConversationMessage[]) {
  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text)
    .join(" ");

  return /\b(new|beginner|first time|never done|never tried|just starting|learning|don't know much|do not know much)\b/i.test(
    userText
  );
}

export function isOverlySpecificBeginnerGoalTip(tip: CategoryTip, history: ConversationMessage[]) {
  if (!userPresentedAsBeginner(history)) {
    return false;
  }

  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text.toLowerCase())
    .join(" ");

  const askedOpenHelp =
    /\bwhat should i\b/.test(userText) ||
    /\bwhere should i\b/.test(userText) ||
    /\bhow do i\b/.test(userText) ||
    /\bwhat do i do\b/.test(userText) ||
    /\bget started\b/.test(userText) ||
    /\bhelp me\b/.test(userText) ||
    /\bwhat to do first\b/.test(userText);

  if (!askedOpenHelp) {
    return false;
  }

  const combined = `${tip.title ?? ""} ${tip.suggestion ?? ""}`.toLowerCase();
  return /specific step|naming a step|more targeted|one part of the|name a step|one pottery step/i.test(combined);
}

export function inferMissedGoalOutcomes(scenario: Scenario, history: ConversationMessage[]) {
  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text.toLowerCase())
    .join(" ");
  const aiText = history
    .filter((message) => message.speaker === "ai")
    .map((message) => message.text.toLowerCase())
    .join(" ");
  const combined = `${userText} ${aiText}`;

  if (userText.split(/\s+/).filter(Boolean).length < 4) {
    return goalOutcomePhrases(scenario.goal).slice(0, 1);
  }

  const missed = goalOutcomePhrases(scenario.goal).filter(
    (outcome) => !outcomeLikelyAddressed(outcome, userText, combined)
  );

  return missed
    .filter((outcome) => !shouldExcuseMissedOutcomeOnFinalTurn(outcome, history))
    .slice(0, MAX_GOAL_TIPS);
}

function outcomeLikelyAddressed(outcome: string, userText: string, combinedText: string) {
  const lower = outcome.toLowerCase();

  if (/specific ask|specific favor|states the specific/i.test(lower)) {
    return !(/\b(one thing|something|this thing)\b/.test(userText) && !/\b(metric|slide|deck|section|risk|file|document|prescription|medication)\b/.test(userText));
  }

  if (/substitute|workaround|alternative/i.test(lower)) {
    return /\b(substitute|alternative|workaround|instead|switch|different)\b/.test(combinedText);
  }

  if (/timeline|event date|when you need|by when/i.test(lower)) {
    return /\b(next week|tomorrow|tonight|friday|monday|saturday|sunday|event|deadline|by\s+\w+|\d{1,2}\/\d{1,2}|in \d+ (day|week))\b/.test(
      combinedText
    );
  }

  if (/fit or sizing|sizing question|answer one fit/i.test(lower)) {
    return /\b(ankle|ankles|length|fit|fitted|taper|narrower|slimmer|size|sizing|all the way|as-is|take off)\b/.test(
      userText
    );
  }

  if (/next step|agree on how|when they can help|leave with/i.test(lower)) {
    return /\b(next step|schedule|later|now|tomorrow|send|minutes|when|agree|let's|we can|pick up|call|pin|start|sounds good|that works|yes|perfect|great)\b/.test(
      combinedText
    );
  }

  if (/recommend/i.test(lower)) {
    return /\b(recommend|suggest|point me|where should|dinner|book|direction)\b/.test(combinedText);
  }

  if (/find out|learn one|learn something|small thing about/i.test(lower)) {
    return /\b(what|how|why|enjoy|favorite|most|longest|been|working|driving|shift|recommend|tell me)\b/.test(userText);
  }

  if (/share what brought|introduce yourself|introduces themselves/i.test(lower)) {
    return /\b(i'm|i am|my name|colby|here for|brought me|came because|our team|company sent|working on)\b/.test(userText);
  }

  if (/stay in touch|reason to stay/i.test(lower)) {
    return /\b(stay in touch|reach out|email|linkedin|connect|follow up|talk again|swap)\b/.test(combinedText);
  }

  if (/medication|prescription|pharmacy/i.test(lower)) {
    return /\b(prescription|medication|pill|dose|pharmacy|refill|issue|problem|wrong|different)\b/.test(userText);
  }

  if (/alteration|alter|taper|hem|fit|fitted|sizing/i.test(lower)) {
    return /\b(alter|altered|alteration|taper|tapered|hem|hemmed|fitted|fit|ankle|pants|dress|garment|sleeve|waist|length|narrower|slimmer)\b/.test(
      userText
    );
  }

  if (/price|estimate|cost/i.test(lower)) {
    return /\b(price|prices|estimate|cost|how much|\$\d|dollar)\b/.test(combinedText);
  }

  if (/confirm|reservation|details they need|information they need/i.test(lower)) {
    if (/price|estimate|cost/i.test(lower)) {
      return /\b(price|prices|estimate|cost|how much|\$\d|dollar)\b/.test(combinedText);
    }
    return /\b(confirm|name|reservation|id|insurance|birth|information|details|need from me)\b/.test(combinedText);
  }

  if (/confirm.*before starting|confirm the next step|next step before starting/i.test(lower)) {
    return /\b(where should|where do i|when are we|when do we|ready to get started|wait for|first instruction|got it|sounds good|i'll head|i will head)\b/.test(
      userText
    );
  }

  if (/order|request|explain what|explain the/i.test(lower)) {
    return /\b(could i|can i|i'd like|i need|i'm looking|order|looking for|explain|help with|issue)\b/.test(userText);
  }

  if (/question|ask for/i.test(lower)) {
    return userText.includes("?") || /\b(what|how|why|who|where|when|ask|wondering|recommend)\b/.test(userText);
  }

  if (/follow up|respond to what|build on what/i.test(lower)) {
    return /\b(that sounds|makes sense|tell me more|interesting|appreciate|got it|okay|sure|thanks)\b/.test(userText);
  }

  const keywords = extractOutcomeKeywords(outcome);
  if (keywords.length === 0) {
    return true;
  }

  const hits = keywords.filter((keyword) => userText.includes(keyword) || combinedText.includes(keyword)).length;
  return hits > 0;
}

export function explainMissedOutcome(outcome: string, history: ConversationMessage[], scenario: Scenario) {
  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text)
    .join(" ");
  const lower = outcome.toLowerCase();

  if (/specific ask|specific favor/i.test(lower)) {
    return "The goal asked for a specific favor or ask, but what you said stayed too vague for your coworker to know exactly what you needed.";
  }

  if (/substitute|workaround|alternative/i.test(lower)) {
    return "The goal included finding out whether there was a substitute or next step, but you never clearly asked about that.";
  }

  if (/leave with a next step/i.test(lower)) {
    return "The goal asked you to leave with a next step agreed, but you ended before confirming what happens next.";
  }

  if (/next step|agree on how|when they can help/i.test(lower)) {
    return "The goal included agreeing on how or when they could help, but you wrapped up without nailing that down.";
  }

  if (/find out|learn one|learn something|small thing/i.test(lower)) {
    return "The goal asked you to learn something specific about them, but your turns never quite got there.";
  }

  if (/share what brought|introduce yourself/i.test(lower)) {
    return "The goal asked you to introduce yourself or share what brought you there, but that never came through clearly.";
  }

  if (/stay in touch|reason to stay/i.test(lower)) {
    return "The goal asked you to leave with a natural reason to stay in touch, but the conversation ended without one.";
  }

  if (/medication|prescription/i.test(lower)) {
    return "The goal centered on explaining the medication issue, but your turns did not make the problem clear enough.";
  }

  if (/recommend/i.test(lower)) {
    return "The goal asked for a useful recommendation or direction, but you did not clearly ask for one.";
  }

  if (/price|estimate|cost/i.test(lower)) {
    return "You asked about the price, but you could confirm the estimate more explicitly before wrapping up.";
  }

  if (/confirm.*(price|estimate|cost)|price or estimate/i.test(lower)) {
    return "The goal included confirming the price or estimate, but you did not clearly confirm what you heard before moving on.";
  }

  if (/confirm|reservation|details they need/i.test(lower)) {
    return "The goal included confirming key details, but that part of the outcome did not come through.";
  }

  if (/order|place a simple order/i.test(lower)) {
    return "The goal included placing your order clearly, but your request stayed hard to act on.";
  }

  if (/question|ask for/i.test(lower) && !userText.includes("?")) {
    return "The goal called for asking a question, but your turns stayed one-sided.";
  }

  const cleaned = outcome.replace(/\.$/, "").trim();
  return `The goal included "${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}", but that outcome did not come through clearly in what you said.`;
}

export function isGenericGoalNote(note: string) {
  const normalized = note.trim().toLowerCase();

  if (mentionsSpecificGoalPiece(note)) {
    return false;
  }

  return (
    /some parts of the scenario goal/i.test(normalized) ||
    /important pieces were left unfinished/i.test(normalized) ||
    /too surface-level/i.test(normalized) ||
    /left unfinished or too surface/i.test(normalized) ||
    /parts of the goal were addressed/i.test(normalized) ||
    /key parts unfinished/i.test(normalized) ||
    /success criteria/i.test(normalized)
  );
}

function mentionsSpecificGoalPiece(note: string) {
  return (
    /: |; |did not fully|didn't fully|missed|never asked|never explained|without asking|without explaining|without finding|without leaving|goal asked|goal included|goal centered/i.test(
      note
    ) || /"[^"]{8,}"/.test(note)
  );
}

export function isVagueGoalSuggestion(suggestion: string, scenario?: Scenario) {
  const trimmed = suggestion.trim();
  if (!trimmed) {
    return true;
  }

  if (/you did not fully (cover|meet)|success criterion/i.test(trimmed)) {
    return true;
  }

  const normalized = trimmed.toLowerCase();
  const vague =
    /^(close the loop|tie your next turn|make your request explicit early|address the scenario goal|work toward the goal|keep practicing|state the specific favor)/i.test(
      normalized
    ) ||
    (/parts of the goal|left unfinished|surface-level/i.test(normalized) && trimmed.length < 110) ||
    /you didn't fully accomplish this part of the scenario goal/i.test(normalized);

  if (vague) {
    return true;
  }

  if (!scenario) {
    return false;
  }

  return !tipReferencesGoal(trimmed, scenario);
}

export function isMergedGoalTip(tip: CategoryTip) {
  const text = `${tip.title ?? ""} ${tip.suggestion}`.trim();
  return (
    (text.match(/you did not fully (cover|meet)/gi) ?? []).length > 0 ||
    (text.match(/success criterion/gi) ?? []).length > 0 ||
    /you didn't fully accomplish this part of the scenario goal/i.test(text) ||
    text.length > 180
  );
}

function tipReferencesGoal(suggestion: string, scenario: Scenario) {
  const text = suggestion.toLowerCase();

  if (
    /you mentioned|you asked|you didn't|you never|you floated|you wrapped|you kept|you jumped|too vague|without naming|without explaining|without acknowledging|goal asked|goal included|goal centered/i.test(
      text
    )
  ) {
    return true;
  }

  const keywords = extractOutcomeKeywords(scenario.goal);
  return [...new Set(keywords)].some((keyword) => text.includes(keyword));
}

export function buildGoalNoteFromMissed(missed: string[]) {
  if (missed.length === 0) {
    return "The scenario goal was only partly accomplished in your turns.";
  }

  if (missed.length === 1) {
    return `The goal was not fully accomplished: ${outcomeTitle(missed[0]!).replace(/\.$/, "")}.`;
  }

  const listed = missed.slice(0, 2).map((outcome) => outcomeTitle(outcome).replace(/\.$/, "")).join("; ");
  return `The goal was not fully accomplished. Missing outcomes included: ${listed}.`;
}

export function buildGoalTipsFromMissed(
  missed: string[],
  scenario: Scenario,
  history: ConversationMessage[]
): CategoryTip[] {
  return missed
    .filter((outcome) => !isWarmthCriterion(outcome))
    .slice(0, MAX_GOAL_TIPS)
    .map((outcome) => ({
      title: outcomeTitle(outcome),
      suggestion: explainMissedOutcome(outcome, history, scenario),
      example: exampleLineForOutcome(outcome, scenario)
    }));
}

function exampleLineForOutcome(outcome: string, scenario: Scenario) {
  const lower = outcome.toLowerCase();

  if (/substitute|workaround|alternative/i.test(lower)) {
    return "Is there a substitute you'd recommend, or what should my next step be?";
  }

  if (/medication|prescription/i.test(lower)) {
    return "I'm having trouble with this prescription and wanted to ask what my options are.";
  }

  if (/specific favor|specific ask/i.test(lower)) {
    return "Could you take a quick look at slide 4 with me? I want to make sure the metric is right before review.";
  }

  if (/leave with a next step/i.test(lower)) {
    return "Yes, please pin the fit now — that works for me.";
  }

  if (/next step|agree on how|when they can help/i.test(lower)) {
    return "If now works, I can pull it up here — otherwise could we grab ten minutes after your meetings?";
  }

  if (/recommend/i.test(lower)) {
    return "Do you have one dinner spot nearby you'd recommend?";
  }

  if (/share what brought|introduce yourself/i.test(lower)) {
    return "I'm Colby — I came because our team is trying to improve handoffs.";
  }

  if (/find out|learn one|learn something|small thing/i.test(lower)) {
    return "What's been the best part of your shift so far?";
  }

  if (/price|estimate|cost/i.test(lower)) {
    return "Could you confirm that $20 to $30 works for me?";
  }

  if (/confirm.*(price|estimate|cost)|price or estimate/i.test(lower)) {
    return "Could you confirm that estimate before we wrap up?";
  }

  if (/confirm|reservation/i.test(lower)) {
    return "I'm checking in under Colby Green for two nights — could you confirm the reservation?";
  }

  if (/alteration|alter|taper|hem/i.test(lower)) {
    return "I need these pants tapered at the ankles for an event next week.";
  }

  if (/next step|leave with/i.test(lower)) {
    return "Yes, please pin the fit now — that works for me.";
  }

  const cleaned = outcome.replace(/\.$/, "").trim();
  return `${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}.`;
}

export function shouldRebuildGoalTips(tips: CategoryTip[]) {
  if (tips.length === 0) {
    return true;
  }

  if (tips.some((tip) => isMergedGoalTip(tip))) {
    return true;
  }

  if (tips.every((tip) => tip.insteadOf && tip.suggestion.length > 15 && !isMergedGoalTip(tip))) {
    return false;
  }

  return tips.some((tip) => !tip.title && isVagueGoalSuggestion(tip.suggestion));
}

export function enrichGoalTipTitles(tips: CategoryTip[], missed: string[]) {
  return tips
    .filter((tip) => !isWarmthCriterion(tip.title ?? tip.suggestion))
    .slice(0, MAX_GOAL_TIPS)
    .map((tip, index) => ({
      ...tip,
      title: tip.title ?? outcomeTitle(missed[index] ?? missed[0] ?? "Goal outcome")
    }));
}
