import { describe, expect, it } from "vitest";
import { CHAPTERS, chapterFinishedBy, chapterGoalCue, chapterMadeBy, chapterViews, currentChapter, nextStep, type ChapterGoal } from "./chapters";
import { MACHINE_CATALOGUE, isRetiredMachine, type MachineKind } from "./machines";

const built = (...kinds: MachineKind[]) => new Set(kinds);
const made = (...goals: ChapterGoal[]) => new Set(goals);
const stock = (gold: number, inventory: Record<string, number> = {}) => ({ gold, inventory });

describe("the chapters", () => {
  it("only ask for buildings that exist", () => {
    for (const chapter of CHAPTERS) for (const kind of chapter.steps) expect(MACHINE_CATALOGUE[kind]).toBeDefined();
  });

  it("are numbered 1 to 4 with no building in two of them, and no retired building", () => {
    expect(CHAPTERS.map((c) => c.number)).toEqual([1, 2, 3, 4]);
    for (const chapter of CHAPTERS) for (const kind of chapter.steps) expect(isRetiredMachine(kind)).toBe(false);
    const all = CHAPTERS.flatMap((c) => c.steps);
    expect(new Set(all).size).toBe(all.length);
  });

  it("never use an em-dash in what Ray says", () => {
    for (const chapter of CHAPTERS) expect(chapter.doneLine).not.toMatch(/[—–]/);
  });
});

describe("chapterViews", () => {
  it("starts a new farm on chapter 1 with the Mill next", () => {
    const views = chapterViews(built(), stock(0), made());
    const current = currentChapter(views);
    expect(current?.chapter.number).toBe(1);
    expect(nextStep(current!)?.kind).toBe("mill");
  });

  it("moves on to the Oven once the Mill is built", () => {
    const current = currentChapter(chapterViews(built("mill"), stock(0), made()))!;
    expect(current.chapter.number).toBe(1);
    expect(nextStep(current)?.kind).toBe("oven");
  });

  it("stays on a food chapter until the food is made, even with its buildings up", () => {
    const views = chapterViews(built("mill", "oven", "stew_pot"), stock(0), made());
    expect(views[0].done).toBe(false);
    expect(views[1].done).toBe(false);
    expect(currentChapter(views)?.chapter.number).toBe(1);
  });

  it("finishes Bread once bread has been made, then Stew", () => {
    const up = built("mill", "oven", "stew_pot");
    expect(currentChapter(chapterViews(up, stock(0), made("bread")))?.chapter.number).toBe(2);
    expect(currentChapter(chapterViews(up, stock(0), made("bread", "stew")))?.chapter.number).toBe(3);
  });

  it("has no current chapter once all four are done", () => {
    const all = new Set(CHAPTERS.flatMap((c) => c.steps));
    expect(currentChapter(chapterViews(all, stock(0), made("bread", "stew")))).toBeNull();
  });

  it("keeps the current chapter on the first unfinished one when they are built out of order", () => {
    const views = chapterViews(built("counter"), stock(0), made());
    expect(views[2].done).toBe(true);
    expect(currentChapter(views)?.chapter.number).toBe(1);
  });
});

describe("what a building still needs", () => {
  it("counts Gold and materials, capped at the price", () => {
    const [mill] = chapterViews(built(), stock(5000, { wood: 4 }), made())[0].steps;
    expect(mill.needs).toEqual([
      { label: "Gold", have: 200, need: 200 },
      { label: "Wood", have: 4, need: 15 },
    ]);
  });

});

describe("chapterFinishedBy", () => {
  it("names the chapter a building completes", () => {
    expect(chapterFinishedBy("counter", built("counter"))?.number).toBe(3);
    expect(chapterFinishedBy("feed_silo", built("feed_silo"))?.number).toBe(4);
  });

  it("never finishes a food chapter on construction", () => {
    expect(chapterFinishedBy("oven", built("mill", "oven"))).toBeNull();
    expect(chapterFinishedBy("stew_pot", built("stew_pot"))).toBeNull();
  });

  it("is null for a building that belongs to no chapter", () => {
    expect(chapterFinishedBy("dairy", built("dairy"))).toBeNull();
  });

  it("names the chapter a first batch completes", () => {
    expect(chapterMadeBy("bread")?.number).toBe(1);
    expect(chapterMadeBy("stew")?.number).toBe(2);
  });
});

describe("chapterGoalCue", () => {
  it("walks bread from wheat to the Oven", () => {
    expect(chapterGoalCue("bread", { wheat: 1 }, []).line).toBe("The Mill still needs 2 Wheat for flour. Grow it in your beds.");
    expect(chapterGoalCue("bread", { wheat: 3 }, []).line).toBe("Grind your wheat into flour at the Mill.");
    expect(chapterGoalCue("bread", { flour: 1 }, []).line).toBe("Bake bread at the Oven.");
  });

  it("asks for only the stew crops still missing", () => {
    expect(chapterGoalCue("stew", { potato: 2, carrot: 2 }, []).line).toBe("Stew still needs 1 Onion. Grow them in your beds.");
    expect(chapterGoalCue("stew", { potato: 2, carrot: 2, onion: 1 }, []).at).toBe("stew_pot");
  });
});
