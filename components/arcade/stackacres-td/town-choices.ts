import type { Point } from "@/lib/stackacres-td/movement";

export interface Choice {
  label: string;
  onPick: () => void;
}

/** Map px from a person's feet to just under them, where the choices hang. */
const BELOW_FEET = 6;

/**
 * The two things the farmer can say to someone he has stopped: small buttons hung under them, like the speech
 * bubbles are hung over them (npc-speech.ts). One set at a time; a pick answers and closes them.
 */
export class TownChoices {
  private el: HTMLDivElement | null = null;
  private who: string | null = null;
  private anchor: () => Point | null = () => null;

  constructor(
    private readonly host: HTMLElement,
    private readonly toCss: (p: Point) => Point,
  ) {}

  get name(): string | null {
    return this.who;
  }

  open(name: string, anchor: () => Point | null, choices: readonly Choice[]): void {
    this.close();
    const el = document.createElement("div");
    el.dataset.townChoices = name;
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", `Talk to ${name}`);
    Object.assign(el.style, {
      position: "absolute",
      transform: "translate(-50%, 0)",
      display: "flex",
      gap: "6px",
      zIndex: "6",
    } satisfies Partial<CSSStyleDeclaration>);
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      Object.assign(button.style, {
        font: "700 13px/1.2 var(--font-sa-display, system-ui), system-ui, sans-serif",
        color: "#2a1c30",
        background: "#f4ecd8",
        border: "2px solid #2a1c30",
        borderRadius: "8px",
        padding: "4px 10px",
        boxShadow: "0 2px 0 rgba(20, 12, 28, 0.35)",
        cursor: "pointer",
        whiteSpace: "nowrap",
      } satisfies Partial<CSSStyleDeclaration>);
      // The world is tapped through the host, so a press on a choice stays a press on a choice.
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        choice.onPick();
      });
      el.appendChild(button);
    }
    this.el = el;
    this.who = name;
    this.anchor = anchor;
    this.host.appendChild(el);
    this.update();
  }

  /** Follows the person; goes if they have. */
  update(): void {
    if (!this.el) return;
    const at = this.anchor();
    if (!at) {
      this.close();
      return;
    }
    const css = this.toCss({ x: at.x, y: at.y + BELOW_FEET });
    this.el.style.left = `${Math.round(css.x)}px`;
    this.el.style.top = `${Math.round(css.y)}px`;
  }

  close(): void {
    this.el?.remove();
    this.el = null;
    this.who = null;
  }
}
