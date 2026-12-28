import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STACKACRES_CROPS } from "./catalogue";
import { FISH_SPECIES } from "./fishing";
import { FRIENDSHIP_NPCS } from "./friendship";
import { STORE_FACTS, STORE_GROW_LINE, STORE_HERO, STORE_TOUR, countWord } from "./store-page";

describe("the store page", () => {
  it("writes small counts as words", () => {
    expect(countWord(4)).toBe("four");
    expect(countWord(16)).toBe("sixteen");
    expect(countWord(20)).toBe("twenty");
    expect(countWord(21)).toBe("21");
  });

  it("promises exactly what the game's own lists hold", () => {
    const text = [STORE_GROW_LINE, ...STORE_TOUR.flatMap((stop) => [stop.title, stop.line])].join(" ").toLowerCase();
    expect(text).toContain(`${countWord(STACKACRES_CROPS.length)} crops`);
    expect(text).toContain(`${countWord(FISH_SPECIES.length)} kinds of fish`);
    expect(text).toContain(`${countWord(FRIENDSHIP_NPCS.length)} neighbours`);
  });

  it("has both sizes of every picture, each described for someone who cannot see it", () => {
    for (const shot of [STORE_HERO, ...STORE_TOUR]) {
      expect(shot.alt.length).toBeGreaterThan(20);
      for (const size of [640, 1280]) {
        expect(existsSync(join(process.cwd(), "public", "stackacres-site", "store", `${shot.file}-${size}.webp`)), `${shot.file}-${size}`).toBe(true);
      }
    }
  });

  it("states the refund terms the refund policy gives", () => {
    const refund = STORE_FACTS.find((fact) => fact.title === "Money back");
    expect(refund?.line).toMatch(/14 days/);
    expect(refund?.line).toMatch(/under 2 hours/);
  });
});

describe("the store page's markup", () => {
  it("has one heading, a described picture per stop, and loads only the first picture early", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { StackAcresStorePage } = await import("@/components/arcade/stackacres/stackacres-store-page");
    const html = renderToStaticMarkup(createElement(StackAcresStorePage, { offer: { unitAmount: 1299, currency: "usd" }, registered: true }));
    expect(html.match(/<h1/g)).toHaveLength(1);
    const pictures = (html.match(/<img [^>]*>/g) ?? []).filter((picture) => picture.includes("sa-shop-shot"));
    expect(pictures).toHaveLength(1 + STORE_TOUR.length);
    for (const picture of pictures) {
      expect(picture).toMatch(/alt="[^"]{20,}"/);
      expect(picture).toMatch(/width="1280"/);
      expect(picture).toMatch(/srcSet="[^"]*640w[^"]*1280w"/);
    }
    expect(pictures.filter((picture) => picture.includes('loading="eager"'))).toHaveLength(1);
    expect(pictures[0]).toContain(`${STORE_HERO.file}-1280.webp`);
    // The second "Get StackAcres" button jumps back to the buy card.
    expect(html).toContain('id="buy"');
  });
});

describe("buying without an account", () => {
  it("offers a button to make one, and no pay control", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { StackAcresBuy } = await import("@/components/arcade/stackacres/stackacres-buy");
    const html = renderToStaticMarkup(createElement(StackAcresBuy, { offer: { unitAmount: 1299, currency: "usd" }, registered: false }));
    expect(html).toMatch(/<a [^>]*class="sa-cta sa-gate-account"[^>]*>Create a free account to buy<\/a>/);
    expect(html).not.toContain("sa-swipe");
    expect(html).not.toContain("sa-pay-button");
    expect(html).toContain("/legal/stackacres-refunds");
  });

  it("shows the pay control with the price to someone signed in", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { StackAcresBuy } = await import("@/components/arcade/stackacres/stackacres-buy");
    const html = renderToStaticMarkup(createElement(StackAcresBuy, { offer: { unitAmount: 1299, currency: "usd" }, registered: true }));
    expect(html).toContain("Buy StackAcres for $12.99");
    expect(html).not.toContain("sa-gate-account");
  });
});
