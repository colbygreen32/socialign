export interface VoiceProfile {
  voiceId: string;
  label: string;
  gender: "female" | "male" | "neutral";
  ageRange: "young" | "adult" | "mature";
  accent: "american" | "british" | "neutral";
  tone: string;
}

export const voiceCatalog: VoiceProfile[] = [
  {
    voiceId: "EXAVITQu4vr4xnSDxMaL",
    label: "Bella",
    gender: "female",
    ageRange: "young",
    accent: "american",
    tone: "soft and approachable"
  },
  {
    voiceId: "FGY2WhTYpPnrIDTdsKH5",
    label: "Laura",
    gender: "female",
    ageRange: "adult",
    accent: "american",
    tone: "warm and upbeat"
  },
  {
    voiceId: "QdXBkuTz3N5kZdpJ53ix",
    label: "Matilda",
    gender: "female",
    ageRange: "mature",
    accent: "american",
    tone: "calm and professional"
  },
  {
    voiceId: "XrExE9yKIg1WjnnlVkGX",
    label: "Matilda alt",
    gender: "female",
    ageRange: "adult",
    accent: "british",
    tone: "friendly and clear"
  },
  {
    voiceId: "21m00Tcm4TlvDq8ikWAM",
    label: "Rachel",
    gender: "female",
    ageRange: "adult",
    accent: "american",
    tone: "confident and articulate"
  },
  {
    voiceId: "MF3mGyEYCl7XYWbV9V6O",
    label: "Elli",
    gender: "female",
    ageRange: "young",
    accent: "american",
    tone: "energetic and youthful"
  },
  {
    voiceId: "NQMJRVvPew6HsaebYnZj",
    label: "Drew",
    gender: "male",
    ageRange: "adult",
    accent: "american",
    tone: "relaxed and conversational"
  },
  {
    voiceId: "nPczCjzI2devNBz1zQrb",
    label: "Brian",
    gender: "male",
    ageRange: "adult",
    accent: "american",
    tone: "deep and steady"
  },
  {
    voiceId: "iP95p4xoKVk53GoZ742B",
    label: "Chris",
    gender: "male",
    ageRange: "young",
    accent: "american",
    tone: "casual and friendly"
  },
  {
    voiceId: "TxGEqnHWrfWFTfGW9XjX",
    label: "Josh",
    gender: "male",
    ageRange: "young",
    accent: "american",
    tone: "laid-back and warm"
  },
  {
    voiceId: "pNInz6obpgDQGcFmaJgB",
    label: "Adam",
    gender: "male",
    ageRange: "adult",
    accent: "american",
    tone: "clear and professional"
  },
  {
    voiceId: "ErXwobaYiN019PkySvjV",
    label: "Antoni",
    gender: "male",
    ageRange: "adult",
    accent: "neutral",
    tone: "smooth and personable"
  },
  {
    voiceId: "VR6AewLTigWG4xSOukaG",
    label: "Arnold",
    gender: "male",
    ageRange: "mature",
    accent: "american",
    tone: "gravelly and grounded"
  },
  {
    voiceId: "yoZ06aMxZJJ28mfd3POQ",
    label: "Sam",
    gender: "male",
    ageRange: "young",
    accent: "american",
    tone: "raspy and informal"
  },
  {
    voiceId: "AZnzlk1XvdvUeBnXmlld",
    label: "Domi",
    gender: "female",
    ageRange: "young",
    accent: "american",
    tone: "bold and direct"
  }
];

export interface PersonaVoiceMatch {
  gender: "female" | "male" | "neutral";
  ageRange: "young" | "adult" | "mature";
  accent?: "american" | "british" | "neutral";
}

export function matchVoice(persona: PersonaVoiceMatch, usedVoiceIds: string[] = []): VoiceProfile {
  const scored = voiceCatalog.map((voice) => {
    let score = 0;
    if (voice.gender === persona.gender) {
      score += 4;
    } else if (persona.gender === "neutral") {
      score += 1;
    }
    if (voice.ageRange === persona.ageRange) {
      score += 3;
    } else if (
      (persona.ageRange === "adult" && (voice.ageRange === "young" || voice.ageRange === "mature")) ||
      (persona.ageRange === "young" && voice.ageRange === "adult") ||
      (persona.ageRange === "mature" && voice.ageRange === "adult")
    ) {
      score += 1;
    }
    if (persona.accent && voice.accent === persona.accent) {
      score += 2;
    }
    if (usedVoiceIds.includes(voice.voiceId)) {
      score -= 3;
    }
    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice ?? voiceCatalog[0];
}
