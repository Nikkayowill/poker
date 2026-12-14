import type { Point } from "@/lib/stackacres-td/movement";

const FADE_MS = 160;
/** How far above the pointer the label sits, in CSS pixels. */
const LIFT = 16;

/**
 * A small name label over whatever the pointer is on: a mouse resting on a building or a person, or a tap
 * that just landed on one. One label at a time, held on the map point it was raised at so it stays with the
 * thing when the camera moves. A tap's label goes by itself after a moment; a hover's goes when the pointer
 * moves off. It never takes a tap: the world underneath still gets it.
 *
 * DOM in the host, like the speech bubbles, so the lettering stays crisp at any zoom.
 */
export class LandmarkLabel {
  private el: HTMLDivElement | null = null;
  private text = "";
  private at: Point = { x: 0, y: 0 };
  private until = Infinity;

  constructor(
    private readonly host: HTMLElement,
    private readonly toCss: (p: Point) => Point,
    private readonly reducedMotion: () => boolean,
  ) {}

  /** The name now showing, if any. */
  get showing(): string | null {
    return this.el ? this.text : null;
  }

  /** Raises the label over a map point. `ms` is how long it stays, or null to stay until `hide`. */
  show(text: string, at: Point, now: number, ms: number | null): void {
    this.at = at;
    this.until = ms === null ? Infinity : now + ms;
    if (this.el && this.text === text) {
      this.place();
      return;
    }
    this.remove();
    this.text = text;
    const el = document.createElement("div");
    el.dataset.landmarkLabel = text;
    Object.assign(el.style, {
      position: "absolute",
      transform: "translate(-50%, -100%)",
      pointerEvents: "none",
      whiteSpace: "nowrap",
      font: "700 12px/1.2 var(--font-sa-display, system-ui), system-ui, sans-serif",
      letterSpacing: "0.02em",
      color: "#f4ecd8",
      background: "rgba(42, 28, 48, 0.86)",
      border: "1px solid rgba(244, 236, 216, 0.35)",
      borderRadius: "6px",
      padding: "2px 7px",
      zIndex: "4",
      opacity: "0",
      transition: this.reducedMotion() ? "none" : `opacity ${FADE_MS}ms linear`,
    } satisfies Partial<CSSStyleDeclaration>);
    el.textContent = text;
    this.host.appendChild(el);
    this.el = el;
    this.place();
    requestAnimationFrame(() => {
      if (this.el === el) el.style.opacity = "1";
    });
  }

  /** Follows the camera and takes the label away once its time is up. */
  update(now: number): void {
    if (!this.el) return;
    if (now >= this.until) {
      this.hide();
      return;
    }
    this.place();
  }

  hide(): void {
    this.remove();
  }

  private place(): void {
    if (!this.el) return;
    const css = this.toCss(this.at);
    this.el.style.left = `${Math.round(css.x)}px`;
    this.el.style.top = `${Math.round(css.y - LIFT)}px`;
  }

  private remove(): void {
    this.el?.remove();
    this.el = null;
    this.text = "";
  }
}
