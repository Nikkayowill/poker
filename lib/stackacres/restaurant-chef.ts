import { hashString } from "@/lib/seeded-random";
import { COOK_STEPS, type CookStep } from "./restaurant-cooking";
import type { DishId } from "./restaurant-menu";
import type { Ticket } from "./restaurant-shift";

export interface ChefBook {
  best: Partial<Record<DishId, number>>;
  streak: number;
  longest: number;
  last: { id: string; servedAt: number; stars: number };
}

export const EXPRESS_MS = 60_000;
export const REQUEST_MARK = 0.85;
export const QUALITY_MARK = 0.65;
export const STATIONS = { prep: "Prep", cook: "Cook", plate: "Plate" };

export function guestRequest(guest: string): CookStep {
  return COOK_STEPS[hashString(guest) % COOK_STEPS.length];
}

export function guestName(guest: string) {
  return guest.charAt(0).toUpperCase() + guest.slice(1);
}

export function review(ticket: Ticket, servedAt: number) {
  const focus = guestRequest(ticket.guest);
  // Award stars at the same precision as the displayed marks. Wages still
  // use the original scores.
  const average = COOK_STEPS.reduce((sum, step) => sum + (ticket.scores[step] ?? 0), 0) / COOK_STEPS.length;
  const quality = Math.round(average * 100) / 100;
  const quick = servedAt - ticket.orderedAt <= EXPRESS_MS;
  const request = Math.round((ticket.scores[focus] ?? 0) * 100) / 100 >= REQUEST_MARK;
  const stars = Number(quick) + Number(request) + Number(quality >= QUALITY_MARK);
  return { quality, quick, request, stars, focus };
}

/** Only a personal, correct-seat delivery earns a review. Never changes Gold. */
export function recordDelivery(book: ChefBook | undefined, ticket: Ticket, servedAt: number): ChefBook {
  const { stars } = review(ticket, servedAt);
  const streak = stars >= 2 ? (book?.streak ?? 0) + 1 : 0;
  return {
    streak,
    last: { id: ticket.id, servedAt, stars },
    longest: Math.max(book?.longest ?? 0, streak),
    best: { ...book?.best, [ticket.dish]: Math.max(book?.best[ticket.dish] ?? 0, stars) },
  };
}

// Keep the first placement visible on a roll. Mastered dishes keep two clues forever.
export function platingHints(book: ChefBook | undefined, dish: DishId): number {
  if (book?.best[dish] === 3) return 2;
  return (book?.streak ?? 0) >= 2 ? 1 : 0;
}
