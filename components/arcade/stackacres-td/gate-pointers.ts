import type { Point } from "@/lib/stackacres-td/movement";
import { GOAL_NOTE_ID } from "@/lib/stackacres/goal";

const SEEN_KEY = "stackacres.gates-seen";
const INSET = { left: 62, right: 10, top: 72, bottom: 112 } as const;
const NEAR_VIEW = 0.15;
const LIFT = 30;
const NOTE_GAP = 6;

export interface GateTarget {
  to: string;
  label: string;
  at: Point;
  out: Point;
}

interface Pointer {
  el: HTMLButtonElement;
  text: HTMLSpanElement;
  arrow: HTMLSpanElement;
}

function readSeen(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export class GatePointers {
  private pointers = new Map<string, Pointer>();
  /** Each pointer's endless arrow nudge. The browser keeps a running animation's element alive, on the page or off
   *  it, so a pointer must stop its own when it goes. */
  private nudges = new Map<string, Animation>();
  private seen = readSeen();

  constructor(
    private readonly host: HTMLElement,
    private readonly toCss: (p: Point) => Point,
    private readonly onTap: (to: string) => void,
    private readonly reducedMotion: () => boolean,
  ) {}

  markSeen(to: string): void {
    if (this.seen.has(to)) return;
    this.seen.add(to);
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify([...this.seen]));
    } catch {
      // Private window: the pointers just come back next visit.
    }
    this.drop(to);
  }

  /** `goal` is the gate the player's next step is through: shown from anywhere on the farm, seen before or not. */
  update(targets: readonly GateTarget[], show: boolean, goal: string | null = null): void {
    const wanted = show ? targets.filter((t) => t.to === goal || !this.seen.has(t.to)) : [];
    for (const to of [...this.pointers.keys()]) {
      if (!wanted.some((t) => t.to === to)) this.drop(to);
    }
    if (wanted.length === 0) return;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width === 0 || height === 0) return;
    const reach = Math.max(width, height) * NEAR_VIEW;
    const note = document.getElementById(GOAL_NOTE_ID)?.getBoundingClientRect();
    const hostAt = note && this.host.getBoundingClientRect();
    for (const target of wanted) {
      const at = this.toCss(target.at);
      const outside = Math.hypot(Math.max(0, -at.x, at.x - width), Math.max(0, -at.y, at.y - height));
      if (outside > reach && target.to !== goal) {
        this.drop(target.to);
        continue;
      }
      const pointer = this.pointers.get(target.to) ?? this.make(target);
      // The road off the farm goes by the town's name while town is where the next step is.
      if (pointer.text.textContent !== target.label) {
        pointer.text.textContent = target.label;
        pointer.el.setAttribute("aria-label", `Walk to ${target.label}`);
      }
      const halfW = pointer.el.offsetWidth / 2;
      const halfH = pointer.el.offsetHeight / 2;
      const cx = width / 2;
      const cy = height / 2 + (INSET.top - INSET.bottom) / 2;
      const dx = at.x - cx;
      const dy = at.y - cy;
      const roomX = Math.max(1, (dx < 0 ? cx - INSET.left : width - INSET.right - cx) - halfW);
      const roomY = Math.max(1, (dy < 0 ? cy - INSET.top : height - INSET.bottom - cy) - halfH);
      const t = Math.min(roomX / Math.max(1, Math.abs(dx)), roomY / Math.max(1, Math.abs(dy)), 1);
      const over = t === 1;
      const left = cx + dx * t;
      pointer.el.style.left = `${Math.round(left)}px`;
      const lifted = cy + dy * t - (over ? LIFT : 0);
      let top = over ? Math.max(lifted, INSET.top + halfH) : lifted;
      // The open note is about this same step, so its sign waits just below rather than underneath.
      if (note && hostAt && left + halfW > note.left - hostAt.left && left - halfW < note.right - hostAt.left) {
        top = Math.max(top, note.bottom - hostAt.top + NOTE_GAP + halfH);
      }
      pointer.el.style.top = `${Math.round(top)}px`;
      const angle = over ? Math.atan2(target.out.y, target.out.x) : Math.atan2(dy, dx);
      pointer.arrow.style.transform = `rotate(${angle}rad)`;
    }
  }

  clear(): void {
    for (const to of [...this.pointers.keys()]) this.drop(to);
  }

  private drop(to: string): void {
    // Without this the removed button lived on, and through its tap handler so did the whole map it belonged to:
    // every return from the home screen left another game, and its pictures, behind.
    this.nudges.get(to)?.cancel();
    this.nudges.delete(to);
    this.pointers.get(to)?.el.remove();
    this.pointers.delete(to);
  }

  private make(target: GateTarget): Pointer {
    const el = document.createElement("button");
    el.type = "button";
    el.dataset.gatePointer = target.to;
    el.setAttribute("aria-label", `Walk to ${target.label}`);
    Object.assign(el.style, {
      position: "absolute",
      transform: "translate(-50%, -50%)",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "5px 9px 5px 11px",
      font: "800 13px/1 var(--font-sa-display, system-ui), system-ui, sans-serif",
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      whiteSpace: "nowrap",
      color: "#2a1c30",
      background: "#f4ecd8",
      border: "2px solid #2a1c30",
      borderRadius: "999px",
      boxShadow: "0 2px 0 rgba(20, 12, 28, 0.35)",
      cursor: "pointer",
      touchAction: "manipulation",
      // Under the top bar and the note that drops from it.
      zIndex: "1",
    } satisfies Partial<CSSStyleDeclaration>);
    const text = document.createElement("span");
    text.textContent = target.label;
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    Object.assign(arrow.style, { display: "inline-block", lineHeight: "0" } satisfies Partial<CSSStyleDeclaration>);
    const nudge = document.createElement("span");
    Object.assign(nudge.style, { display: "inline-block", lineHeight: "0" } satisfies Partial<CSSStyleDeclaration>);
    nudge.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 8h9M8 3l5 5-5 5" fill="none" stroke="#2a1c30" stroke-width="2.4" stroke-linecap="square"/></svg>';
    arrow.appendChild(nudge);
    el.append(text, arrow);
    // The scene reads taps off the host: a tap on this must not also be a tap on the ground under it.
    for (const type of ["pointerdown", "pointerup", "pointercancel", "pointermove"] as const) {
      el.addEventListener(type, (event) => event.stopPropagation());
    }
    el.addEventListener("click", (event) => {
      event.stopPropagation();
      this.onTap(target.to);
    });
    if (!this.reducedMotion()) {
      this.nudges.set(target.to, nudge.animate([{ transform: "translateX(0)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }], {
        duration: 1100,
        iterations: Infinity,
      }));
    }
    this.host.appendChild(el);
    const pointer = { el, text, arrow };
    this.pointers.set(target.to, pointer);
    return pointer;
  }
}
