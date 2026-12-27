export type TableFormat = "cash" | "heads-up" | "tournament";

export const TABLE_FORMATS: ReadonlyArray<{ id: TableFormat; label: string; blurb: string }> = [
  { id: "cash", label: "Texas Hold’em", blurb: "6-max, sit down and play" },
  { id: "heads-up", label: "Heads-Up", blurb: "2-max, until someone busts" },
  { id: "tournament", label: "Tournament", blurb: "6-max Sit & Go, winner takes all" },
];
