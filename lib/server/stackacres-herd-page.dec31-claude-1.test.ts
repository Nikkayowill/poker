import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AnimalPage } from "@/components/arcade/stackacres/animal-page";
import { LIVES } from "@/lib/stackacres/bloodlines";
import { STACKACRES_DAY_MS, growDayAt } from "@/lib/stackacres/clock";
import { calendar } from "@/lib/stackacres/regional";
import { adjustGold, ensureProfile } from "./profile-store";
import { __ageStackAcresHerdForTest, __resetStackAcresHerdsForTest } from "./stackacres-herd-book-store";
import {
  careForStackAcresAnimal, nameStackAcresAnimalFor, pairStackAcresAnimalsFor, readStackAcres, retireStackAcresStock, visitStackAcresStudFor, welcomeStackAcresYoungFor,
} from "./stackacres-service";
import { createStackAcresUnit } from "./stackacres-store";

/** The first morning of an autumn, when sheep pair up. */
const AUTUMN = (() => {
  let at = Date.UTC(2026, 11, 27);
  while (calendar(growDayAt(at, 0)).season !== 2 || calendar(growDayAt(at, 0)).date !== 1) at += STACKACRES_DAY_MS;
  return new Date(at);
})();

beforeEach(() => __resetStackAcresHerdsForTest());

async function flock(...names: string[]) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, 500_000 - profile.goldBalance);
  const ids: string[] = [];
  for (const name of names) {
    const unit = await createStackAcresUnit(profile.id, {
      stock: "pig", stake: 170, yieldQuantity: 4, startedAt: AUTUMN, readyAt: new Date(AUTUMN.getTime() + 60_000), lastFedAt: AUTUMN, lastWateredAt: null, permanent: true,
    });
    await nameStackAcresAnimalFor(token, { unitId: unit.id, name }, AUTUMN);
    await careForStackAcresAnimal(token, unit.id, AUTUMN);
    ids.push(unit.id);
  }
  return { token, id: profile.id, ids };
}

/** The words on one animal's page, from what the server sends the browser. */
async function page(token: string, unitId: string): Promise<string> {
  const view = await readStackAcres(token, AUTUMN);
  const none = () => {};
  const html = renderToStaticMarkup(createElement(AnimalPage, {
    unit: view.units.find((unit) => unit.id === unitId)!, book: view.herd!, units: view.units, growDay: growDayAt(AUTUMN.getTime(), 0),
    today: AUTUMN.toISOString().slice(0, 10), gold: 500_000, busy: false, pen: null,
    onName: none, onPair: none, onVisitStud: none, onEnterFair: none, onWelcome: none, onGoodbye: none, onMakeRoom: none, onBack: none,
  }));
  return html.split(/<[^<>]*>/).filter(Boolean).join(" ").replace(/\s+/g, " ");
}

it("follows a pair from the match to a goodbye", async () => {
  const { token, id, ids: [ada, moss, fern] } = await flock("Ada", "Moss", "Fern");
  expect(await page(token, ada)).toContain("Moss");
  await pairStackAcresAnimalsFor(token, { unitId: ada, withId: moss }, AUTUMN);

  // Nothing is born yet, and the other parent's page and place in the list say so.
  expect(await page(token, ada)).toContain("With Moss.");
  for (const who of [moss, fern]) {
    expect(await page(token, who)).toContain("Moss has a lamb on the way with Ada.");
    expect(await page(token, who)).not.toContain("Moss has had young");
  }

  // Renamed and then gone, while the lamb is still to come.
  await nameStackAcresAnimalFor(token, { unitId: moss, name: "Bramble" }, AUTUMN);
  await retireStackAcresStock(token, moss, AUTUMN);
  await nameStackAcresAnimalFor(token, { unitId: ada, name: "Ada" }, AUTUMN);
  expect(await page(token, ada)).toContain("With Bramble, who has left the farm.");

  __ageStackAcresHerdForTest(id, LIVES.pig.carryDays);
  const { born } = await welcomeStackAcresYoungFor(token, { unitId: ada }, AUTUMN);
  expect(await page(token, born!.unitId)).toMatch(/Parents Ada Bramble · left the farm/);
  expect(await page(token, ada)).toContain("Ada has had young this year.");
});

it("says the visiting sire is the other parent, not one who left", async () => {
  const { token, id, ids: [ada] } = await flock("Ada");
  await visitStackAcresStudFor(token, { unitId: ada }, AUTUMN);
  expect(await page(token, ada)).toMatch(/With \w+ the visiting ram\. The lamb/);
  __ageStackAcresHerdForTest(id, LIVES.pig.carryDays);
  const { born } = await welcomeStackAcresYoungFor(token, { unitId: ada }, AUTUMN);
  const lamb = await page(token, born!.unitId);
  expect(lamb).toMatch(/Parents Ada \w+ the visiting ram/);
  expect(lamb).not.toContain("left the farm");
});
