import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FirstDaysCard } from "@/components/arcade/stackacres/stackacres-first-days";
import { firstDaysChecklist, firstDaysMark, firstDaysNext, firstDaysTip, type FirstDaysState } from "./first-days";

const dug = { done: ["letter", "dig"], hidden: false } as const;

function firstRow(state: FirstDaysState) {
  const html = renderToStaticMarkup(createElement(FirstDaysCard, {
    state, nextStep: null, onReadLetter() {}, onHide() {},
  }));
  return html.match(/<strong>([^<]+)/)?.[1];
}

it("puts planting and watering first when the farmer digs before weeding", () => {
  expect(firstDaysNext(dug)?.id).toBe("plant");
  expect(firstDaysTip(dug)).toContain("Plant some seed");
  expect(firstRow(dug)).toBe("Plant some seed");

  const sown = firstDaysMark(dug, "plant");
  expect(firstDaysNext(sown)?.id).toBe("water");
  expect(firstRow(sown)).toBe("Water it");
  expect(firstDaysTip(sown)).toBeNull();
  expect(firstDaysNext(firstDaysMark(sown, "water"))?.id).toBe("clear");
  expect(sown.done).toEqual(["letter", "dig", "plant"]);
});

it("leaves weeding open when rain takes care of the first bed", () => {
  const sown = firstDaysMark(dug, "plant");
  const wet = firstDaysChecklist(sown, [{ stock: "radish", state: "working", isWatered: true }]);
  expect(firstRow(wet)).toBe("Pull the weeds");
  expect(firstDaysNext(sown)?.id).toBe("water");
});
