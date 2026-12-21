import type { Point } from "@/lib/stackacres-td/movement";
import type { TownTalkChoices } from "../stackacres/world-contract";

export interface Choice {
  label: string;
  onPick: () => void;
}

/**
 * The two things the farmer can say to someone he has stopped. The buttons live on that person's card in the dialog
 * dock (stackacres-dialog-dock.tsx); this keeps track of who they are for and tells the page when they open and close.
 * One set at a time; the scene closes them when he walks off or leaves them hanging.
 */
export class TownChoices {
  private who: string | null = null;
  private anchor: () => Point | null = () => null;

  constructor(private readonly emit: (open: TownTalkChoices | null) => void) {}

  get name(): string | null {
    return this.who;
  }

  open(name: string, anchor: () => Point | null, choices: readonly Choice[]): void {
    this.who = name;
    this.anchor = anchor;
    this.emit({ name, choices: choices.map((choice) => ({ label: choice.label, pick: choice.onPick })) });
  }

  /** Goes if the person has. */
  update(): void {
    if (this.who && !this.anchor()) this.close();
  }

  close(): void {
    if (this.who === null) return;
    this.who = null;
    this.emit(null);
  }
}
