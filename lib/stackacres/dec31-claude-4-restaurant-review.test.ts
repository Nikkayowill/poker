import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RestaurantManagerDialogue } from "@/components/arcade/stackacres/restaurant-manager-dialogue";
import { RestaurantReview } from "@/components/arcade/stackacres/restaurant-review";
import { newRestaurant, type RestaurantState } from "./restaurant";
import { STATIONS, guestRequest, recordDelivery } from "./restaurant-chef";
import { managerGreeting } from "./restaurant-manager";
import { orderWage, type Ticket } from "./restaurant-shift";

const ORDERED = 1_000_000;
const GUEST = "marigold";
const focus = guestRequest(GUEST);

function panel(scores: Ticket["scores"], waited: number) {
  const ticket: Ticket = {
    id: "work-0-0", guest: GUEST, seat: "a", dish: "venison_stew", step: "serve", by: "you",
    from: ORDERED, until: null, orderedAt: ORDERED, scores,
  };
  const fresh = newRestaurant("p", ORDERED);
  const state: RestaurantState = {
    ...fresh, version: 1,
    shift: { ...fresh.shift, chef: recordDelivery(undefined, ticket, ORDERED + waited) },
  };
  const html = renderToStaticMarkup(createElement(RestaurantReview, {
    state, ticket, servedAt: ORDERED + waited, now: ORDERED + waited,
    onClose: () => {}, onNext: async () => {},
  }));
  return { ticket, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}

describe("one delivered order's review", () => {
  it("shows this ticket's wage as not yet collected, and names the guest's request", () => {
    const { ticket, text } = panel({ prep: 0.9, cook: 0.9, plate: 0.9 }, 30_000);
    expect(text).toContain(`${orderWage(ticket)} Gold wage to collect · 1 in a row`);
    expect(text).toContain(`★ ${STATIONS[focus]} 90% Guest request · goal 85%`);
  });

  it("keeps the base wage and no stars for a ticket that scored zero and ran long", () => {
    const { text } = panel({}, 179_999);
    expect(text).toContain("35 Gold wage to collect · 0 in a row");
    expect(text).toContain("☆ 180s Goal 60s");
    expect(text).toContain("☆ Average 0% Goal 65% · +0 Gold");
    expect(text).toContain(`☆ ${STATIONS[focus]} 0% Guest request · goal 85%`);
  });

  it("ties the wage's bonus to the average, not to stars or speed", () => {
    const scores = { prep: 0.8, cook: 0.8, plate: 0.8 };
    const quick = panel(scores, 1_000).text;
    const slow = panel(scores, 170_000).text;
    expect(quick).toContain("1 in a row");
    expect(slow).toContain("0 in a row");
    for (const text of [quick, slow]) {
      expect(text).toContain("55 Gold wage to collect");
      expect(text).toContain("★ Average 80% Goal 65% · +20 Gold");
    }
    expect(panel({ prep: 1, cook: 1, plate: 1 }, 1_000).text).toContain("★ Average 100% Goal 65% · +25 Gold");
  });

  it("marks the request at the figure it prints", () => {
    expect(panel({ [focus]: 0.846 }, 1_000).text).toContain(`★ ${STATIONS[focus]} 85%`);
    expect(panel({ [focus]: 0.844 }, 1_000).text).toContain(`☆ ${STATIONS[focus]} 84%`);
  });
});

describe("Marlowe's report of a staffed shift", () => {
  function said(served: number, lost: number, pay: number) {
    const line = managerGreeting({
      status: { title: "Lunch, until 2 PM", fix: null }, staffCount: 2, hasOpenOrders: false,
      employeeShift: false, owner: true, visits: 1, tillPay: pay, business: { served, lost, pay },
    });
    return renderToStaticMarkup(createElement(RestaurantManagerDialogue, {
      line, approved: false, busy: false, workLabel: null, deskLabel: "Open the desk", fixLabel: null,
      onFix: () => {}, onShift: () => {}, onDesk: () => {}, onClose: () => {},
    }));
  }

  it("claims no Gold when every order was missed", () => {
    const html = said(0, 3, 0);
    expect(html).toContain("0 guests served, and 3 left without eating.");
    expect(html).not.toContain("Gold in it");
  });

  it("shows a long till total whole", () => {
    expect(said(9_999, 0, 1_234_567)).toContain("There is 1,234,567 Gold in it.");
  });
});
