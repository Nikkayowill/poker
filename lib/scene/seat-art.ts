/**
 * Which character plate to draw at each racetrack seat, and where. Plates are shot at several angles because the
 * seats sit at different angles to the camera.
 */

import { SEAT_ART_CHARACTERS, type SeatArtCharacter } from "./seat-art.generated";

export type { SeatArtCharacter };
export { SEAT_ART_CHARACTERS };

export function seatArtCharacter(id: string): SeatArtCharacter | null {
  return SEAT_ART_CHARACTERS.find((c) => c.id === id) ?? null;
}

export function seatArtSrc(characterId: string, angle: number): string {
  return `/table2d5/seats/${characterId}/${angle}.webp`;
}

export const SEAT_ART_SLOT = {
  scale: 1,
  crown: 0.02,
} as const;

export interface SeatArtOverride {
  /** Overrides `SEAT_ART_SLOT.scale` for this seat only. */
  scale?: number;
  /** Overrides `SEAT_ART_SLOT.crown` for this seat only. */
  crown?: number;
  offsetX?: number;
  offsetY?: number;
}

export const SEAT_ART_OVERRIDES: Partial<Record<number, SeatArtOverride>> = {
  1: { scale: 1.2, offsetX: 10, offsetY: 20 },
  2: { scale: 1.1, offsetX: 10, offsetY: 0 },
  5: { scale: 1.1, offsetX: 30, offsetY: 10 },
};

export const DESKTOP_SEAT_ART_OVERRIDES: Partial<Record<number, SeatArtOverride>> = {
  1: { scale: 1.3, offsetX: 10, offsetY: 20 },
  2: { scale: 1.1, offsetX: 10, offsetY: 0 },
  5: { scale: 1.1, offsetX: 30, offsetY: 10 },
};

export const DESKTOP_BREAKPOINT_PX = 1024;

function getActiveOverrides(isDesktop?: boolean): Partial<Record<number, SeatArtOverride>> {
  const desktop = isDesktop ?? (typeof window !== "undefined" && window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT_PX}px)`).matches);
  return desktop ? DESKTOP_SEAT_ART_OVERRIDES : SEAT_ART_OVERRIDES;
}

export function seatArtSlotFor(slot: number, isDesktop?: boolean): { scale: number; crown: number; offsetX: number; offsetY: number } {
  const override = getActiveOverrides(isDesktop)[slot];
  return {
    scale: override?.scale ?? SEAT_ART_SLOT.scale,
    crown: override?.crown ?? SEAT_ART_SLOT.crown,
    offsetX: override?.offsetX ?? 0,
    offsetY: override?.offsetY ?? 0,
  };
}

export interface SeatArtBox {
  left: number;
  top: number;
  width: number;
  height: number;
  mirror: boolean;
}

export function seatArtBox(
  head: { x: number; y: number },
  hands: { x: number; y: number },
  aspect: number,
  mirror: boolean,
  slot: { scale: number; crown: number; offsetX: number; offsetY: number },
): SeatArtBox | null {
  const fit = hands.y - head.y;
  if (fit <= 0) return null;
  const height = (fit / (1 - slot.crown)) * slot.scale;
  const width = height * aspect;
  const bottom = hands.y + slot.offsetY;
  return {
    left: head.x - width / 2 + slot.offsetX,
    top: bottom - height,
    width,
    height,
    mirror,
  };
}

export interface SeatArtPick {
  src: string;
  aspect: number;
  mirror: boolean;
}

export function pickSeatArt(character: SeatArtCharacter, offsetDeg: number): SeatArtPick {
  const magnitude = Math.abs(offsetDeg);
  const sorted = [...character.angles].sort((a, b) => a - b);
  const flattest = sorted[0] ?? 0;
  const turned = sorted[1] ?? flattest;
  const angle = magnitude <= turned ? flattest : turned;
  return {
    src: seatArtSrc(character.id, angle),
    aspect: character.box.width / character.box.height,
    mirror: offsetDeg < 0,
  };
}
