import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StackAcresPeople } from "@/components/arcade/stackacres/stackacres-people";
import { FRIENDSHIP_NPCS, freshFriendship, friendshipView, type NpcId, type StackAcresFriendshipView, type StoredFriendship } from "./friendship";
import { neighboursPage, peoplePage, type PersonRow } from "./people-page";
import { afterTalk, FRESH_MEMORY, type TalkRecord } from "./talk/memory";

const now = new Date("2026-12-30T12:00:00Z");
function roster(ray: Partial<StoredFriendship> = {}) {
  const views = Object.fromEntries(FRIENDSHIP_NPCS.map((id) => [
    id, friendshipView(id, { ...freshFriendship(), ...(id === "ray" ? ray : {}) }, now),
  ])) as Record<NpcId, StackAcresFriendshipView>;
  return peoplePage(views);
}

function render(rows: PersonRow[], memory: TalkRecord = {}) {
  return renderToStaticMarkup(createElement(StackAcresPeople, { rows, readNeighbours: () => neighboursPage(memory, 3) }));
}

describe("People in the farm menu", () => {
  it("keeps the first friendship goal without announcing every unopened story", () => {
    const html = render(roster());
    for (const id of FRIENDSHIP_NPCS) expect(html).toContain(`/portraits/${id}-sheet.png`);
    expect(html).toContain("9 more friendship points");
    expect(html).toContain("a story to tell");
    expect(html).not.toContain("sa-people-story");
    expect(html).toContain("Still to meet");
  });

  it("counts days together even after two conversations on the first day", () => {
    const once = afterTalk(FRESH_MEMORY, [], 2);
    const twice = afterTalk(once, [], 2);
    expect(render([], { cora: twice })).toContain("/portraits/cora-sheet.png");
    expect(render([], { cora: twice })).toContain("Talked on 1 day");
    expect(render([], { cora: afterTalk(twice, [], 3) })).toContain("Talked on 2 days");
  });

  it("keeps the remembered gift separate from today's gift status", () => {
    const prior = { points: 5, lovedGift: { item: "meat_pie", day: "2026-12-28" } };
    const html = render(roster(prior));
    expect(html).toContain("Loved the hearty meat pie you brought.");
    expect(html).not.toContain("Has had a gift today.");
    expect(render(roster({ ...prior, lastGiftedDay: "2026-12-30" }))).toContain("Has had a gift today.");
  });

  it("flags a waiting first chapter and keeps progress once it is heard", () => {
    const waiting = render(roster({ points: 9 }));
    expect(waiting).toContain("has-news");
    expect(waiting).toContain("Has something to tell you.");
    const heard = render(roster({ points: 24, storyChapter: 1, storyDay: "2026-12-30" }));
    expect(heard).toContain("Story: 1 of 4 told.");
    expect(heard).not.toContain("has-news");
  });

  it("distinguishes a finished story from a legacy save without story or gift records", () => {
    const finished = render(roster({ points: 75, storyChapter: 4 }));
    expect(finished).toContain("As close as can be.");
    expect(finished).toContain("Has told you their whole story.");
    const legacy = render(roster({ points: 75, storyChapter: null }));
    expect(legacy).toContain("As close as can be.");
    expect(legacy).not.toContain("sa-people-story");
    expect(legacy).not.toContain("Loved");
    const empty = render(roster().map((row) => ({ ...row, story: null })));
    expect(empty).not.toContain("a story to tell");
    expect(empty).toContain("Still to meet");
  });
});
