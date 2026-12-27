import type { GameSnapshot } from "@/lib/game/types";
import type { SoundEffect } from "./manifest";
import { soundForSeatAction } from "./seat-action-sound";

export const HUGE_POT_BIG_BLINDS = 100;

export function tableSounds(
  previous: GameSnapshot | null,
  current: GameSnapshot | null,
): SoundEffect[] {
  // A repeated version (a realtime echo behind the fetch that applied it) must be silent, or every sound plays
  // twice. So must sitting down at a table.
  if (!current || !previous) return [];
  if (current.id !== previous.id || current.version <= previous.version) return [];

  const sounds: SoundEffect[] = [];
  const seatBefore = (id: string) => previous.seats.find((seat) => seat.id === id);

  if (current.handNumber > previous.handNumber) {
    sounds.push("deal");
  } else {
    const revealed = current.community.length - previous.community.length;
    if (revealed === 3 && previous.community.length === 0) sounds.push("flop");
    else if (revealed > 0) sounds.push("card");

    // True when act() already played this bet on tap, so its chips are not heard twice. A posted blind has no
    // sound of its own.
    const mine = current.seats.find((seat) => seat.isMine);
    const mineBefore = mine && seatBefore(mine.id);
    const mineAlreadySounded =
      !!mineBefore &&
      mine!.lastAction !== mineBefore.lastAction &&
      soundForSeatAction(mine!.lastAction) !== null;

    const chipsMoved = current.seats.some((seat) => {
      const before = seatBefore(seat.id);
      if (!before || !(seat.streetBet > before.streetBet)) return false;
      if (seat.isMine && mineAlreadySounded) return false;
      return true;
    });
    if (chipsMoved) sounds.push("chips");

    const acted = current.seats.find((seat) => {
      if (seat.isMine) return false;
      const before = seatBefore(seat.id);
      return before && seat.lastAction !== before.lastAction;
    });
    const seatSound = soundForSeatAction(acted?.lastAction ?? null);
    if (seatSound) sounds.push(seatSound);
  }

  const mine = current.seats.find((seat) => seat.isMine);
  if (mine?.isCurrent && !seatBefore(mine.id)?.isCurrent) sounds.push("your-turn");

  if (current.status === "complete" && previous.status !== "complete") {
    const isHuge = current.pot >= current.bigBlind * HUGE_POT_BIG_BLINDS;
    sounds.push(isHuge ? "win" : "win-modest");
  }

  const latestLog = current.log[0];
  if (latestLog && latestLog.id !== previous.log[0]?.id && latestLog.text.includes("ran out of time")) {
    sounds.push("timeout");
  }

  return sounds;
}
