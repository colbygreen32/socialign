import type { CategoryTip, ConversationMessage, Scenario } from "./types";

export interface WarmthProfile {
  toneLabel: string;
  expectations: string[];
}

const WARMTH_BY_SCENARIO: Record<string, WarmthProfile> = {
  "coffee-shop-chat": {
    toneLabel: "light, friendly counter chat",
    expectations: [
      "a quick personable opener or thank-you",
      "a relaxed pace that fits a casual coffee shop moment",
      "brief friendliness without oversharing"
    ]
  },
  "library-help-desk": {
    toneLabel: "respectful and appreciative",
    expectations: [
      "a calm, polite tone that fits a quiet library",
      "clear appreciation for the librarian's help",
      "curiosity without sounding demanding"
    ]
  },
  "uber-small-talk": {
    toneLabel: "relaxed and curious",
    expectations: [
      "easy back-and-forth interest in the driver's day",
      "a little sharing without dominating the conversation",
      "a conversational tone that feels natural in a rideshare"
    ]
  },
  "conference-networking": {
    toneLabel: "warm but professional",
    expectations: [
      "genuine interest in what the other person shared",
      "a reciprocal tone that builds connection without pitching",
      "thoughtful follow-up questions"
    ]
  },
  "hotel-check-in": {
    toneLabel: "efficient and courteous",
    expectations: [
      "friendly professionalism with front desk staff",
      "a clear, unhurried tone after travel",
      "brief warmth without small-talk overload"
    ]
  },
  "coworker-favor": {
    toneLabel: "collegial and considerate",
    expectations: [
      "acknowledging your coworker's time or situation",
      "a direct but respectful ask",
      "appreciation without over-apologizing"
    ]
  },
  pharmacy: {
    toneLabel: "calm and courteous under pressure",
    expectations: [
      "a patient, respectful tone toward staff at a busy counter",
      "a brief thank-you or acknowledgment of their help",
      "staying composed even when the setting feels rushed"
    ]
  }
};

const WARMTH_EXAMPLES: Record<string, string> = {
  "coffee-shop-chat": "Thanks — it looks calm in here today. Could I get a medium drip coffee?",
  "library-help-desk": "Thanks for the help — that's exactly the kind of recommendation I was hoping for.",
  "uber-small-talk": "That sounds like a long day — what do you like most about driving around the city?",
  "conference-networking": "That teamwork angle is interesting — we run into the same issue on my team.",
  "hotel-check-in": "Thanks — it's been a long travel day. Do you have one dinner spot you'd recommend nearby?",
  "coworker-favor": "I know you're heading into meetings — do you have two minutes to look at one metric with me?",
  pharmacy: "Thanks for taking a moment — I know it's busy. I'm having trouble with a prescription and wanted to ask about it."
};

export function warmthProfileForScenario(scenario: Scenario): WarmthProfile {
  if (WARMTH_BY_SCENARIO[scenario.id]) {
    return WARMTH_BY_SCENARIO[scenario.id];
  }

  const combined = `${scenario.setting} ${scenario.goal} ${scenario.userRole} ${scenario.aiRole}`.toLowerCase();

  if (/coworker|teammate|colleague|office|project|deliverable|meeting/.test(combined)) {
    return WARMTH_BY_SCENARIO["coworker-favor"];
  }

  if (/driver|uber|\brideshare\b|\bpassenger\b/.test(combined)) {
    return WARMTH_BY_SCENARIO["uber-small-talk"];
  }

  if (/pharmac|pharmacy|prescription|medication|drugstore|chemist/.test(combined)) {
    return WARMTH_BY_SCENARIO.pharmacy;
  }

  if (/barista|coffee shop|coffee counter|coffee-shop/.test(combined)) {
    return WARMTH_BY_SCENARIO["coffee-shop-chat"];
  }

  if (/librarian|library/.test(combined)) {
    return WARMTH_BY_SCENARIO["library-help-desk"];
  }

  if (/hotel|front desk|guest|check-in/.test(combined)) {
    return WARMTH_BY_SCENARIO["hotel-check-in"];
  }

  if (/conference|networking|attendee/.test(combined)) {
    return WARMTH_BY_SCENARIO["conference-networking"];
  }

  return {
    toneLabel: `appropriate for a ${scenario.userRole} talking with a ${scenario.aiRole}`,
    expectations: [
      `a tone that fits ${scenario.setting.charAt(0).toLowerCase()}${scenario.setting.slice(1)}`,
      "connection without forcing friendliness",
      "respect for the other person's role"
    ]
  };
}

export function isGenericWarmthNote(note: string) {
  const trimmed = note.trim();

  if (/^this scenario called for/i.test(trimmed) && /—|especially|needed|missed/i.test(trimmed)) {
    return false;
  }

  return (
    /tone could better match what this scenario called for/i.test(trimmed) ||
    /there was some connection, but the tone/i.test(trimmed) ||
    (/some connection/i.test(trimmed) && /tone/i.test(trimmed)) ||
    /could have been warmer/i.test(trimmed)
  );
}

export function isVagueWarmthSuggestion(suggestion: string, scenario?: Scenario) {
  const trimmed = suggestion.trim();
  if (!trimmed) {
    return true;
  }

  const normalized = trimmed.toLowerCase();
  const vague =
    /^(add warmth|be warmer|show more warmth|add a brief friendly beat|build more connection)\b/i.test(normalized) ||
    (/tone could better match/i.test(normalized) && trimmed.length < 120);

  if (vague) {
    return true;
  }

  if (!scenario) {
    return false;
  }

  return !tipReferencesWarmth(trimmed, scenario);
}

function tipReferencesWarmth(suggestion: string, scenario: Scenario) {
  const text = suggestion.toLowerCase();
  const profile = warmthProfileForScenario(scenario);

  if (/this scenario called for|expected tone|setting called for|collegial|relaxed|friendly|professional|courteous|considerate/i.test(text)) {
    return true;
  }

  return profile.expectations.some((expectation) => text.includes(expectation.toLowerCase().slice(0, 18)));
}

function hasGratitude(text: string) {
  return /\b(thanks|thank you|appreciate|grateful)\b/.test(text);
}

function hasRapport(text: string) {
  return /\b(how's|how is|how has|hope your|good to|nice to|sounds like|that makes sense|long day)\b/.test(text);
}

function hasTimeAwareness(text: string) {
  return /\b(if you have|when you have|two minutes|quick minute|no rush|busy|meetings|second)\b/.test(text);
}

export function inferWarmthGaps(scenario: Scenario, history: ConversationMessage[], profile = warmthProfileForScenario(scenario)) {
  const userText = history
    .filter((message) => message.speaker === "user")
    .map((message) => message.text.toLowerCase())
    .join(" ");
  const gaps: string[] = [];
  const combined = `${scenario.setting} ${scenario.userRole} ${scenario.aiRole}`.toLowerCase();

  if (scenario.id === "coworker-favor" || /coworker|teammate|colleague/.test(combined)) {
    if (!hasTimeAwareness(userText)) {
      gaps.push("acknowledging your coworker's time");
    }
    if (!hasGratitude(userText)) {
      gaps.push("a note of appreciation for their help");
    }
  } else if (scenario.id === "uber-small-talk" || /\bdriver\b|\bpassenger\b|\brideshare\b|\buber\b/.test(combined)) {
    if (!hasRapport(userText)) {
      gaps.push("relaxed interest in their day or experience");
    }
  } else if (scenario.id === "coffee-shop-chat" || /barista|coffee shop|coffee counter/.test(combined)) {
    if (!hasRapport(userText) && !/\b(morning|thanks|have a)\b/.test(userText)) {
      gaps.push("a small friendly touch beyond the transaction");
    }
  } else if (/pharmac|pharmacy|prescription|medication|drugstore|chemist/.test(combined)) {
    if (!hasGratitude(userText)) {
      gaps.push("a brief thank-you for their help at the counter");
    }
    if (/\bbusy\b/.test(scenario.setting.toLowerCase()) && !hasTimeAwareness(userText)) {
      gaps.push("patience and courtesy in a busy setting");
    }
  } else if (scenario.id === "hotel-check-in" || /front desk|guest/.test(combined)) {
    if (!hasGratitude(userText)) {
      gaps.push("courteous appreciation after travel");
    }
  } else if (scenario.id === "conference-networking" || /networking|attendee/.test(combined)) {
    if (!hasRapport(userText)) {
      gaps.push("building on what they shared before moving on");
    }
  } else if (scenario.id === "library-help-desk" || /librarian/.test(combined)) {
    if (!hasGratitude(userText)) {
      gaps.push("appreciation for the librarian's expertise");
    }
  }

  if (gaps.length === 0 && !hasGratitude(userText) && !hasRapport(userText)) {
    gaps.push(`more of the ${profile.toneLabel} warmth this setting expects`);
  }

  return gaps.slice(0, 2);
}

export function buildWarmthNote(scenario: Scenario, history: ConversationMessage[]) {
  const profile = warmthProfileForScenario(scenario);
  const gaps = inferWarmthGaps(scenario, history, profile);
  const expected = profile.expectations.slice(0, 2).join(" and ");

  if (gaps.length > 0) {
    return `This scenario called for ${profile.toneLabel} — especially ${expected}. Your tone missed ${gaps.join(" and ")}.`;
  }

  return `This scenario called for ${profile.toneLabel} — especially ${expected}. Your exchanges stayed a bit flat for that context.`;
}

export function buildWarmthTips(scenario: Scenario, history: ConversationMessage[]): CategoryTip[] {
  const profile = warmthProfileForScenario(scenario);
  const gaps = inferWarmthGaps(scenario, history, profile);
  const gap = gaps[0] ?? "context-appropriate warmth";

  return [
    {
      suggestion: `This scenario called for ${profile.toneLabel}. It needed ${profile.expectations.join("; ")}. Your tone was light on ${gap}.`,
      example: warmthExampleForScenario(scenario, gap)
    }
  ];
}

function warmthExampleForScenario(scenario: Scenario, gap: string) {
  if (WARMTH_EXAMPLES[scenario.id]) {
    return WARMTH_EXAMPLES[scenario.id];
  }

  const combined = `${scenario.setting} ${scenario.goal} ${scenario.userRole} ${scenario.aiRole}`.toLowerCase();
  if (/pharmac|pharmacy|prescription|medication|drugstore|chemist/.test(combined)) {
    return WARMTH_EXAMPLES.pharmacy;
  }

  if (/coworker|time/.test(gap)) {
    return "I know you're busy — do you have a quick minute to sanity-check one thing with me?";
  }

  if (/appreciation|gratitude|courteous/.test(gap)) {
    return "Thanks for taking a moment — I really appreciate it.";
  }

  if (/relaxed|day|driver/.test(gap)) {
    return "Sounds like a full day — how long have you been doing this route?";
  }

  return `Thanks — I appreciate your help with this ${scenario.aiRole.toLowerCase()} conversation.`;
}

export function enrichWarmthTips(tips: CategoryTip[], scenario: Scenario, history: ConversationMessage[]): CategoryTip[] {
  if (tips.length === 0) {
    return buildWarmthTips(scenario, history);
  }

  const profile = warmthProfileForScenario(scenario);
  const gaps = inferWarmthGaps(scenario, history, profile);
  const gap = gaps[0] ?? profile.expectations[0];

  return tips.map((tip, index) => {
    if (tip.suggestion.toLowerCase().includes(profile.toneLabel.toLowerCase())) {
      return tip;
    }

    if (index === 0) {
      return {
        ...tip,
        suggestion: `This scenario called for ${profile.toneLabel}. It needed ${profile.expectations.join("; ")}. Your tone was light on ${gap}. ${tip.suggestion}`
      };
    }

    return tip;
  });
}
