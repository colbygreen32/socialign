import { countFillerTerms } from "./fillers";

const DISCOURSE_OPENER_PREFIX = /^(yeah|yep|yes|ok|okay|well|so|right|sure|alright|hey|hi)\b[,.!\s]*/i;
const DISCOURSE_ONLY = /^(yeah|yep|yes|ok|okay|well|so|right|sure|alright|hey|hi)[.!?]*$/i;

export function stripLeadingDiscourse(text: string) {
  return text.trim().replace(DISCOURSE_OPENER_PREFIX, "").trim();
}

export function isWeakFluencyExample(example: string, insteadOf: string) {
  const exampleText = example.trim();
  const quoteText = insteadOf.trim();
  const exampleWords = exampleText.replace(/[.!?]+$/, "").split(/\s+/).filter(Boolean).length;
  const quoteWords = quoteText.split(/\s+/).filter(Boolean).length;

  if (DISCOURSE_ONLY.test(exampleText)) {
    return true;
  }

  if (exampleWords <= 1 && quoteWords > 4) {
    return true;
  }

  return exampleWords < Math.max(4, Math.ceil(quoteWords * 0.3)) && quoteWords > 10;
}

function capitalize(text: string) {
  const trimmed = text.trim();
  if (!trimmed) {
    return trimmed;
  }

  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isQuestionPhrase(text: string) {
  const trimmed = text.trim().replace(/[.!?…]+$/, "");
  if (!trimmed) {
    return false;
  }

  return (
    /^(could|can|would|will|shall|do|does|did|is|are|was|were|am|have|has|had|what|how|why|who|where|when|which)\b/i.test(
      trimmed
    ) || /\b(if you have|do you|have you|would you|could you|can you|any idea|wondering)\b/i.test(trimmed)
  );
}

function punctuatePhrase(text: string) {
  const trimmed = text.trim().replace(/[.!?…]+$/, "");
  if (!trimmed) {
    return trimmed;
  }

  return `${capitalize(trimmed)}${isQuestionPhrase(trimmed) ? "?" : "."}`;
}

function cleanFillers(quote: string) {
  return quote
    .replace(/\b(um+|uh+|erm|ah+|hm+|m+h+m+)\b/gi, "")
    .replace(/,\s*like\s*,/gi, ", ")
    .replace(/\b(you know|sort of|kind of)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/^[\s,.;:-]+/, "")
    .trim();
}

function tightenPhrase(text: string) {
  return text
    .replace(/\bone thing\b/gi, "")
    .replace(/\bi do have one thing\b/gi, "I have something")
    .replace(/\ba little bit\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim();
}

function extractAskIntent(text: string) {
  const patterns = [
    /\bif you have(?: a)? (?:second|minute|moment)[^.!?]*/i,
    /\bi need you to[^.!?]*/i,
    /\bcould you[^.!?]*/i,
    /\bcan you[^.!?]*/i,
    /\bwould you[^.!?]*/i,
    /\bi have(?: some)? time[^.!?]*/i,
    /\bwe can schedule[^.!?]*/i
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      return tightenPhrase(match[0]);
    }
  }

  return "";
}

export function buildClearerAlternative(quote: string) {
  const cleaned = cleanFillers(quote);
  const withoutOpener = stripLeadingDiscourse(cleaned);
  const source = withoutOpener || cleaned;
  const sentences = source.match(/[^.!?]+[.!?]+/g)?.map((sentence) => sentence.trim()) ?? [source];
  const wordCount = source.split(/\s+/).filter(Boolean).length;

  if (sentences.length > 1) {
    const lead = sentences[0].replace(/[.!?]+$/, "").trim();
    const remainder = sentences.slice(1).join(" ").trim();
    const askIntent = extractAskIntent(remainder) || tightenPhrase(remainder.split(/[.!?]/)[0] ?? remainder);

    if (lead && askIntent) {
      const ask = askIntent.length > 110 ? `${askIntent.slice(0, 107).trimEnd()}…` : askIntent;
      return `${punctuatePhrase(lead)} ${punctuatePhrase(ask)}`;
    }
  }

  if (wordCount > 14) {
    const askIntent = extractAskIntent(source);
    if (askIntent) {
      const lead = source.split(/[,.]/)[0]?.trim();
      if (lead && !DISCOURSE_ONLY.test(lead)) {
        return `${punctuatePhrase(lead)} ${punctuatePhrase(askIntent)}`;
      }

      return punctuatePhrase(askIntent);
    }

    const compact = tightenPhrase(source).split(/,/).slice(0, 2).join(",").trim();
    return punctuatePhrase(compact);
  }

  return punctuatePhrase(source);
}

export function normalizeFluencyExample(example: string) {
  return punctuatePhrase(example);
}

export function explainUnclearPhrase(quote: string) {
  const words = quote.split(/\s+/).length;
  const fillers = [...new Set(countFillerTerms(quote))];

  if (fillers.length > 0) {
    const fillerLabel = fillers.length === 1 ? `"${fillers[0]}"` : fillers.map((term) => `"${term}"`).join(" and ");
    return `${fillerLabel} ${fillers.length === 1 ? "is a filler phrase that" : "are filler phrases that"} interrupt the sentence and bury the main point, so the listener has to replay the phrase to catch what you meant.`;
  }

  if (words > 28) {
    return "This turn stacks several ideas in one long phrase, so the listener has to work harder to find the key point.";
  }

  if (!/[.!?]$/.test(quote) && words > 12) {
    return "The thought trails off without a complete sentence, so your meaning feels unfinished.";
  }

  if (/\b(this|that|it|thing|stuff)\b/i.test(quote) && words < 18) {
    return "Vague wording like this leaves the referent unclear, so the listener may not know exactly what you mean.";
  }

  return "The wording is indirect, so your main point does not land as quickly as it could.";
}
