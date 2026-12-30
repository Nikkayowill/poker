import { nearestThatWay } from "@/lib/stackacres-td/gamepad-controls";

/** Where the keyboard's focus may go, and moving it by direction. Shared by sheets, the keyboard and a controller. */

export const MODAL = '[aria-modal="true"]';
const FOCUSABLE = 'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** The sheet on top: the last one in the page that is drawn. */
export function topModal(): HTMLElement | null {
  const open = Array.from(document.querySelectorAll<HTMLElement>(MODAL)).filter((sheet) => sheet.getClientRects().length > 0);
  return open[open.length - 1] ?? null;
}

/** What Tab would stop on inside `within`, in order. */
export function focusable(within: HTMLElement): HTMLElement[] {
  return Array.from(within.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((each) => {
    if (each.hasAttribute("disabled") || each.closest("[inert]") || each.getClientRects().length === 0) return false;
    // A key that has been put away is still in the page, faded out and deaf to presses.
    const style = getComputedStyle(each);
    return style.visibility !== "hidden" && style.pointerEvents !== "none";
  });
}

export type Way = "up" | "down" | "left" | "right";

/** Moves the focus to the nearest stop that way inside `screen`. Says whether there was one to move to. */
export function moveFocus(screen: HTMLElement, way: Way): boolean {
  const stops = focusable(screen);
  const from = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[nearestThatWay(stops.map((stop) => stop.getBoundingClientRect()), from, way)];
  if (!next || next === stops[from]) return false;
  next.focus();
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}


/** The timed kitchen games. Their keys answer a press of Space, not a click, and the focus must stay on them. */
export const TIMED_GAME = ".sa-cook-round, .sa-kitchen-heat-stage";
