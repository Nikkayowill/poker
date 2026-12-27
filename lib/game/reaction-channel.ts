/** Cosmetic emoji at a seat. Never game state: no engine action, no version bump, nothing stored. */

export const REACTIONS = [
  { id: "angry", label: "Angry" },
  { id: "facepalm", label: "SMH" },
  { id: "tired", label: "Tired" },
  { id: "confused", label: "Why is this happening?" },
  { id: "nice_hand", label: "Nice hand" },
  { id: "lucky", label: "Got lucky" },
] as const;

export type ReactionId = (typeof REACTIONS)[number]["id"];

const REACTION_IDS: ReadonlySet<string> = new Set(REACTIONS.map((reaction) => reaction.id));

export function isReactionId(value: unknown): value is ReactionId {
  return typeof value === "string" && REACTION_IDS.has(value);
}

export function reactionLabel(id: ReactionId): string {
  return REACTIONS.find((reaction) => reaction.id === id)?.label ?? "Reaction";
}

export const PLAYER_REACTION = "PLAYER_REACTION";

export const REACTION_COOLDOWN_MS = 2500;

export const REACTION_BUBBLE_MS = 2200;

export function reactionChannelName(gameId: string): string {
  return `table:${gameId}:reactions`;
}

export interface PlayerReactionEvent {
  seatId: string;
  reactionId: ReactionId;
  sentAt: number;
}

/** Reads a broadcast payload into the envelope, or null if it isn't one. */
export function parsePlayerReaction(payload: unknown): PlayerReactionEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { seatId?: unknown; reactionId?: unknown; sentAt?: unknown };
  if (typeof body.seatId !== "string" || body.seatId === "") return null;
  if (!isReactionId(body.reactionId)) return null;
  const sentAt = typeof body.sentAt === "number" && Number.isFinite(body.sentAt)
    ? body.sentAt
    : Date.now();
  return { seatId: body.seatId, reactionId: body.reactionId, sentAt };
}
