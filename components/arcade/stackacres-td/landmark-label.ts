import type { Point } from "@/lib/stackacres-td/movement";

const FADE_MS = 160;
const LIFT = 16;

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
