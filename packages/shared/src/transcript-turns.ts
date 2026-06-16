import type { ConversationMessage } from "./types";

export function userTurnIndexForMessage(history: ConversationMessage[], messageId: string) {
  let turn = 0;

  for (const message of history) {
    if (message.speaker !== "user") {
      continue;
    }

    turn += 1;
    if (message.id === messageId) {
      return turn;
    }
  }

  return null;
}

export function mapUserTurnIndices(history: ConversationMessage[]) {
  const turnIndexByMessageId = new Map<string, number>();
  let turn = 0;

  for (const message of history) {
    if (message.speaker !== "user") {
      continue;
    }

    turn += 1;
    turnIndexByMessageId.set(message.id, turn);
  }

  return turnIndexByMessageId;
}
