export const FILLER_REGEX =
  /\b(u+m+|u+h+|e+r+m*|a+h+|h+m+|m+h+m+|like|you know|sort of|kind of|basically|actually|literally|i guess)\b/gi;

const PRONOUNS = new Set(["you", "i", "we", "they", "he", "she", "it"]);
const AUXILIARIES = new Set(["do", "did", "does", "would", "could", "should", "can", "will"]);

export function normalizeFillerTerm(term: string) {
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

function getWordContext(text: string, start: number, length: number) {
  const before = text.slice(0, start);
  const after = text.slice(start + length);
  const prevWord = (before.match(/(\b[\w']+)\s*$/i)?.[1] ?? "").toLowerCase();
  const prevTwoMatch = before.match(/(\b[\w']+)\s+(\b[\w']+)\s*$/i);
  const prevTwo = prevTwoMatch ? `${prevTwoMatch[1].toLowerCase()} ${prevTwoMatch[2].toLowerCase()}` : "";
  const nextWord = (after.match(/^\s*(\b[\w']+)/i)?.[1] ?? "").toLowerCase();

  return { before, after, prevWord, prevTwo, nextWord };
}

export function isLikeFillerUsage(text: string, start: number) {
  const { before, after, prevWord, prevTwo, nextWord } = getWordContext(text, start, 4);
  const [auxiliary, subject] = prevTwo.split(" ");

  if (AUXILIARIES.has(auxiliary) && subject === "you") {
    return false;
  }

  if (PRONOUNS.has(prevWord)) {
    return false;
  }

  if (prevWord === "would" || prevWord === "'d") {
    return false;
  }

  if (nextWord === "to") {
    return false;
  }

  if (["a", "an", "the", "this", "that", "one", "some", "any"].includes(nextWord)) {
    return false;
  }

  if (["looks", "sounds", "feels", "seems", "something", "anything", "nothing", "what", "how"].includes(prevWord)) {
    return false;
  }

  if (/\bwhat(?:'s| is)\s+it\s+$/i.test(before)) {
    return false;
  }

  const surrounding = text.slice(Math.max(0, start - 2), start + 6);
  if (/,\s*like\s*,/i.test(surrounding)) {
    return true;
  }

  if (/^[\s"'(]*like\s*,/i.test(text.slice(start))) {
    return true;
  }

  if (["was", "were", "is", "am", "are"].includes(prevWord)) {
    return true;
  }

  if (
    ["really", "super", "totally", "pretty", "so", "very", "kinda", "kind", "sorta", "sort", "just", "honestly"].includes(
      nextWord
    )
  ) {
    return true;
  }

  if (
    ["make", "get", "want", "think", "say", "go", "try", "need", "mean"].includes(prevWord) &&
    nextWord === "not"
  ) {
    return true;
  }

  if (prevWord === "it's" || prevTwo === "that is") {
    return true;
  }

  return false;
}

export function isKindOfFillerUsage(text: string, start: number) {
  const { prevWord } = getWordContext(text, start, 7);

  if (["what", "any", "some", "this", "that", "the", "a", "an"].includes(prevWord)) {
    return false;
  }

  if (["was", "were", "is", "am", "are", "been", "it's", "that's", "i", "we", "he", "she", "they"].includes(prevWord)) {
    return true;
  }

  return false;
}

export function isSortOfFillerUsage(text: string, start: number) {
  const { prevWord } = getWordContext(text, start, 7);

  if (["what", "any", "some", "this", "that", "the", "a", "an"].includes(prevWord)) {
    return false;
  }

  if (["was", "were", "is", "am", "are", "it's", "that's", "i", "we"].includes(prevWord)) {
    return true;
  }

  return false;
}

export function isContextualFiller(term: string, text: string, start: number, matchedText: string) {
  const normalized = normalizeFillerTerm(term || matchedText);

  if (normalized === "like") {
    return isLikeFillerUsage(text, start);
  }

  if (normalized === "kind of") {
    return isKindOfFillerUsage(text, start);
  }

  if (normalized === "sort of") {
    return isSortOfFillerUsage(text, start);
  }

  if (normalized === "yeah") {
    return isTrailingYeahFiller(text, start);
  }

  return true;
}

export function isTrailingYeahFiller(text: string, start: number) {
  const trimmed = text.trim();
  const afterMatch = text.slice(start).match(/^\s*yeah\b/i);
  if (!afterMatch) {
    return false;
  }

  const before = text.slice(0, start).trimEnd();
  const after = text.slice(start + afterMatch[0].length).trim();

  if (after.length > 0 && !/^[.!?…]+$/.test(after)) {
    return false;
  }

  if (/^yeah\b/i.test(trimmed) && start <= 2) {
    return false;
  }

  if (/\bbut\s*$/i.test(before) || /[,.]\s*$/.test(before)) {
    return true;
  }

  return /\syeah\b[.!?…]*$/i.test(text);
}

export function countFillerTerms(text: string) {
  const regex = new RegExp(FILLER_REGEX.source, "gi");
  const matches: string[] = [];

  for (const match of text.matchAll(regex)) {
    const filler = match[0];
    const start = match.index ?? 0;

    if (isContextualFiller(filler, text, start, filler)) {
      matches.push(normalizeFillerTerm(filler));
    }
  }

  for (const match of text.matchAll(/\byeah\b/gi)) {
    const start = match.index ?? 0;
    if (isTrailingYeahFiller(text, start)) {
      matches.push("yeah");
    }
  }

  return matches;
}

export interface FillerOccurrenceContext {
  term: string;
  before: string;
  filler: string;
  after: string;
}

export function extractFillerOccurrencesFromText(text: string, contextChars = 50): FillerOccurrenceContext[] {
  const occurrences: FillerOccurrenceContext[] = [];
  const regex = new RegExp(FILLER_REGEX.source, "gi");

  for (const match of text.matchAll(regex)) {
    const filler = match[0];
    const start = match.index ?? 0;

    if (!isContextualFiller(filler, text, start, filler)) {
      continue;
    }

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

  for (const match of text.matchAll(/\byeah\b/gi)) {
    const start = match.index ?? 0;
    if (!isTrailingYeahFiller(text, start)) {
      continue;
    }

    const filler = match[0];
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
      term: "yeah",
      before,
      filler,
      after
    });
  }

  return occurrences;
}

export function textHasFillerLanguage(text: string) {
  return countFillerTerms(text).length > 0;
}
