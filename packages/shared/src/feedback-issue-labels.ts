import type { CategoryTip, FeedbackCategoryKey, FeedbackIssueTarget } from "./types";

export function labelForFeedbackCategory(category: FeedbackCategoryKey) {
  if (category === "fillerWords") {
    return "Filler words";
  }

  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function tipHeading(tip: CategoryTip, category: FeedbackCategoryKey) {
  if (category === "goal" && tip.title) {
    return tip.title;
  }

  if (category === "fluency" && tip.insteadOf) {
    return "Why it wasn't clear";
  }

  if (category === "warmth") {
    return "What this scenario called for";
  }

  return tip.title ?? "Try this";
}

export function tipsModalTitle(category: FeedbackCategoryKey) {
  if (category === "goal") {
    return "What you missed";
  }

  if (category === "warmth") {
    return "Warmth for this scenario";
  }

  return "Ways to score higher";
}

export function tipExampleLabel(category: FeedbackCategoryKey) {
  if (category === "goal") {
    return "Try adding";
  }

  if (category === "warmth") {
    return "Try sounding like";
  }

  return "Try saying";
}

export function labelForFeedbackIssueTarget(target: FeedbackIssueTarget) {
  if (target.type === "wentWell") {
    return "What went well section";
  }

  if (target.type === "couldImprove") {
    return "Could improve section";
  }

  if (target.type === "transcript") {
    return "Transcript";
  }

  if (target.type === "transcriptTurn") {
    return `Your turn ${target.turnIndex} in the transcript`;
  }

  const categoryLabel = labelForFeedbackCategory(target.category);

  if (target.type === "category") {
    return `${categoryLabel} score and note`;
  }

  return `${categoryLabel} tip ${target.tipIndex + 1}`;
}
