/**
 * Accent strings observed on ElevenLabs shared voices (sample of 1000 voices, Jun 2026).
 * Used for validation and API filtering — not an official ElevenLabs enum.
 */
export const SHARED_VOICE_ACCENTS = [
  "acadian",
  "aegean",
  "african",
  "african american",
  "american",
  "andalusian",
  "arabic",
  "argentine",
  "australian",
  "awadhi",
  "bavarian",
  "beijing mandarin",
  "bengali",
  "berlinerisch",
  "bhojpuri",
  "brazilian",
  "british",
  "canadian",
  "canary islands",
  "central",
  "chicago",
  "chilean",
  "chinese",
  "colombian",
  "copenhagen",
  "dominican",
  "egyptian",
  "european",
  "filipino",
  "flemish",
  "french",
  "german",
  "gujarati",
  "gyeongsang",
  "hindi",
  "indian",
  "indonesian",
  "irish",
  "istanbul",
  "italian",
  "jamaican",
  "japanese",
  "jordanian",
  "kansai",
  "kanto",
  "khariboli",
  "kiev",
  "kuwaiti",
  "kyushu",
  "latin american",
  "malay",
  "malaysian",
  "marathi",
  "mazovian",
  "meridional",
  "mexican",
  "milanese",
  "moravian",
  "moscow",
  "new zealand",
  "nigerian",
  "northern",
  "omani",
  "oslo",
  "parisian",
  "peninsular",
  "peruvian",
  "polish",
  "portuguese",
  "punjabi",
  "quebec",
  "received pronunciation",
  "romanesco",
  "russian",
  "saudi",
  "scottish",
  "scouse",
  "seoul",
  "singaporean",
  "south african",
  "southern",
  "spanish",
  "standard",
  "stockholm",
  "swabian",
  "swedish",
  "swiss",
  "taiwan mandarin",
  "transylvanian",
  "turkish",
  "tuscan",
  "ukrainian",
  "us midwest",
  "us southern",
  "venezuelan",
  "welsh",
  "yorkshire"
] as const;

export type SharedVoiceAccent = (typeof SHARED_VOICE_ACCENTS)[number];

/** English-friendly accents we ask OpenAI to choose from for practice scenarios. */
export const PERSONA_ACCENTS = [
  "american",
  "british",
  "australian",
  "indian",
  "african american",
  "canadian",
  "irish",
  "scottish",
  "southern",
  "us southern",
  "us midwest",
  "new zealand",
  "nigerian",
  "south african",
  "jamaican",
  "received pronunciation",
  "latin american",
  "mexican",
  "filipino",
  "singaporean",
  "welsh",
  "yorkshire",
  "northern"
] as const;

export type PersonaAccent = (typeof PERSONA_ACCENTS)[number];

const sharedAccentSet = new Set<string>(SHARED_VOICE_ACCENTS);
const personaAccentSet = new Set<string>(PERSONA_ACCENTS);

export function isSharedVoiceAccent(value: string): value is SharedVoiceAccent {
  return sharedAccentSet.has(value.trim().toLowerCase());
}

export function isPersonaAccent(value: string): value is PersonaAccent {
  return personaAccentSet.has(value.trim().toLowerCase());
}

export function formatPersonaAccentsForPrompt() {
  return PERSONA_ACCENTS.join("|");
}
