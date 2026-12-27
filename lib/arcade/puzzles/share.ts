import type { ConnectionsLevel, ConnectionsSnapshot } from "./connections";
import type { WordStackSnapshot, WordStackTile, WordStackWordTier } from "./word-stack";

const WORD_STACK_BLOCKS: Record<WordStackTile, string> = {
  correct: "\u{1F7E9}",
  present: "\u{1F7E7}",
  absent: "\u{2B1B}",
};

const CONNECTIONS_BLOCKS: Record<ConnectionsLevel, string> = {
  0: "\u{1F7E8}",
  1: "\u{1F7E9}",
  2: "\u{1F7E6}",
  3: "\u{1F7EA}",
};

const WORD_STACK_SHARE_TIERS: Readonly<Record<WordStackWordTier, string>> = { 1: "(Hard)", 2: "(Harder)", 3: "(Hardest)" };

function wordStackScoreLine(snapshot: WordStackSnapshot): string {
  return snapshot.status === "won" ? `${snapshot.guesses.length}/${snapshot.maxGuesses}` : `X/${snapshot.maxGuesses}`;
}

export function wordStackGrid(snapshot: WordStackSnapshot): string {
  return snapshot.results
    .map((row) => row.map((tile) => WORD_STACK_BLOCKS[tile]).join(""))
    .join("\n");
}

/** The link goes last, after a gap: some apps turn a leading URL into a preview and hide the grid. */
function shareBody(lines: string[], link?: string): string {
  return [...lines, ...(link ? ["", link] : [])].join("\n");
}

/** Null while a round is live: a grid shared midway is a spoiler. */
export function wordStackShareText(snapshot: WordStackSnapshot, link?: string): string | null {
  if (snapshot.status === "active") return null;
  return shareBody([
    `StackChips Word Stack #${snapshot.puzzleNumber}${snapshot.wordTier ? ` ${WORD_STACK_SHARE_TIERS[snapshot.wordTier]}` : ""} ${wordStackScoreLine(snapshot)}`,
    "",
    wordStackGrid(snapshot),
  ], link);
}

function connectionsGrid(snapshot: ConnectionsSnapshot): string {
  return (snapshot.guessRows ?? [])
    .map((row) => row.map((level) => CONNECTIONS_BLOCKS[level]).join(""))
    .join("\n");
}

export function connectionsShareText(snapshot: ConnectionsSnapshot, link?: string): string | null {
  if (snapshot.status === "active" || !snapshot.guessRows) return null;
  return shareBody([`StackChips Connections #${snapshot.puzzleNumber}`, "", connectionsGrid(snapshot)], link);
}

export function puzzleShareTitle(
  game: "word-stack" | "connections",
  puzzleNumber: number,
): string {
  const name = game === "word-stack" ? "Word Stack" : "Connections";
  return `StackChips ${name} #${puzzleNumber}`;
}
