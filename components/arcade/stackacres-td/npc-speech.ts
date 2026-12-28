import type { Point } from "@/lib/stackacres-td/movement";
import { hasRoomToSpeak, type SpeechBox } from "@/lib/stackacres/speech-room";

const FADE_MS = 220;
const ABOVE_HEAD = 34;
/** The clock, energy and Gold keys sit in this strip. A bubble that would cover them waits until it is clear. */
export const HUD_STRIP = 50;
const EDGE = 6;

interface Bubble {
  el: HTMLDivElement;
  anchor: () => Point | null;
  born: number;
  ms: number;
  width: number;
  height: number;
  tail: HTMLElement;
  /** Where it shows on the screen, or null while it is hidden. */
  box: SpeechBox | null;
  /** Somebody was already talking there. It stays hidden for good, so words never flash up for their last moment. */
  talkedOver: boolean;
}

export class SpeechBubbles {
  private bubbles = new Map<string, Bubble>();

  constructor(
    private readonly host: HTMLElement,
    private readonly toCss: (p: Point) => Point,
  ) {}

  say(name: string, partner: string, text: string, ms: number, now: number, anchor: () => Point | null): void {
    this.drop(partner);
    this.drop(name);
    const el = document.createElement("div");
    el.setAttribute("role", "status");
    el.dataset.npcSpeech = name;
    Object.assign(el.style, {
      position: "absolute",
      transform: "translate(-50%, -100%)",
      pointerEvents: "none",
      maxWidth: "168px",
      width: "max-content",
      textAlign: "center",
      font: "700 13px/1.25 var(--font-sa-display, system-ui), system-ui, sans-serif",
      color: "#2a1c30",
      background: "#f4ecd8",
      border: "2px solid #2a1c30",
      borderRadius: "8px",
      padding: "4px 8px",
      boxShadow: "0 2px 0 rgba(20, 12, 28, 0.35)",
      // Under the top bar, so words never hide the clock or the Gold.
      zIndex: "1",
      opacity: "0",
      transition: `opacity ${FADE_MS}ms linear`,
    } satisfies Partial<CSSStyleDeclaration>);
    el.textContent = text;
    const tail = document.createElement("div");
    Object.assign(tail.style, {
      position: "absolute",
      left: "50%",
      bottom: "-6px",
      width: "8px",
      height: "8px",
      background: "#f4ecd8",
      borderRight: "2px solid #2a1c30",
      borderBottom: "2px solid #2a1c30",
      transform: "translateX(-50%) rotate(45deg)",
    } satisfies Partial<CSSStyleDeclaration>);
    el.appendChild(tail);
    this.host.appendChild(el);
    const bubble = { el, anchor, born: now, ms, width: el.offsetWidth, height: el.offsetHeight, tail, box: null, talkedOver: false };
    this.bubbles.set(name, bubble);
    this.place(bubble);
    requestAnimationFrame(() => {
      el.style.opacity = "1";
    });
  }

  update(now: number): void {
    for (const [name, bubble] of this.bubbles) {
      const age = now - bubble.born;
      if (age >= bubble.ms + FADE_MS || !bubble.anchor()) {
        this.drop(name);
        continue;
      }
      if (age >= bubble.ms) bubble.el.style.opacity = "0";
      this.place(bubble);
    }
  }

  private place(bubble: Bubble): void {
    const at = bubble.anchor();
    if (!at) return;
    const css = this.toCss({ x: at.x, y: at.y - ABOVE_HEAD });
    // Kept whole on the screen, with its tail still on whoever is talking. Somebody out of view says nothing.
    const wide = this.host.clientWidth;
    const half = bubble.width / 2;
    const x = Math.max(half + EDGE, Math.min(wide - half - EDGE, css.x));
    const reach = half - 12;
    bubble.tail.style.left = `calc(50% + ${Math.round(Math.max(-reach, Math.min(reach, css.x - x)))}px)`;
    bubble.el.style.left = `${Math.round(x)}px`;
    bubble.el.style.top = `${Math.round(css.y)}px`;
    const top = css.y - bubble.height;
    const box = { left: x - half, top, width: bubble.width, height: bubble.height };
    const inView = css.x >= 0 && css.x <= wide && top >= HUD_STRIP;
    if (inView && !hasRoomToSpeak(box, this.boxesBefore(bubble))) bubble.talkedOver = true;
    bubble.box = inView && !bubble.talkedOver ? box : null;
    bubble.el.style.visibility = bubble.box ? "visible" : "hidden";
  }

  /** Whoever spoke first keeps their place. A Map runs in the order it was filled. */
  private boxesBefore(bubble: Bubble): SpeechBox[] {
    const boxes: SpeechBox[] = [];
    for (const other of this.bubbles.values()) {
      if (other === bubble) break;
      if (other.box) boxes.push(other.box);
    }
    return boxes;
  }

  private drop(name: string): void {
    this.bubbles.get(name)?.el.remove();
    this.bubbles.delete(name);
  }

  clear(): void {
    for (const name of [...this.bubbles.keys()]) this.drop(name);
  }
}
