import type { Point } from "@/lib/stackacres-td/movement";
import type { TownTalkChoices } from "../stackacres/world-contract";

export interface Choice {
  label: string;
  onPick: () => void;
}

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

  update(): void {
    if (this.who && !this.anchor()) this.close();
  }

  close(): void {
    if (this.who === null) return;
    this.who = null;
    this.emit(null);
  }
}
