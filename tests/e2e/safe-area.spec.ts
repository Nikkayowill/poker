import { expect, test, type BrowserContext, type Page } from "./fixtures";

const PORTRAIT = { top: 59, right: 0, bottom: 34, left: 0 };
const LANDSCAPE = { top: 0, right: 59, bottom: 21, left: 59 };

type Insets = typeof PORTRAIT;

async function withInsets(context: BrowserContext, insets: Insets) {
  await context.addInitScript((values: Insets) => {
    const apply = () => {
      const style = document.createElement("style");
      style.dataset.testInsets = "";
      style.textContent = `:root{--safe-top:${values.top}px;--safe-right:${values.right}px;`
        + `--safe-bottom:${values.bottom}px;--safe-left:${values.left}px}`;
      document.head.appendChild(style);
    };
    if (document.head) apply();
    else document.addEventListener("DOMContentLoaded", apply, { once: true });
  }, insets);
}

async function collect(page: Page, watched: string) {
  return page.evaluate((selector) => {
    const seen = new Set<Element>();
    return [...document.querySelectorAll(selector)]
      .filter((el) => {
        if (seen.has(el)) return false;
        seen.add(el);
        const style = getComputedStyle(el);
        return style.display !== "none" && style.visibility !== "hidden";
      })
      .map((el) => {
        const box = el.getBoundingClientRect();
        return {
          name: `${el.tagName.toLowerCase()}.${String(el.className).split(" ").filter(Boolean)[0] ?? ""}`,
          depth: (() => { let d = 0, node: Element | null = el; while ((node = node.parentElement)) d += 1; return d; })(),
          contains: [...document.querySelectorAll(selector)].filter((other) => other !== el && el.contains(other)).length,
          top: box.top, bottom: box.bottom, left: box.left, right: box.right,
          width: box.width, height: box.height,
        };
      })
      .filter((b) => b.width > 0 && b.height > 0);
  }, watched);
}

test.describe("safe-area insets", () => {
  test("arcade/duel/menu shells clear the notch too", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await withInsets(context, PORTRAIT);
    try {
      const page = await context.newPage();
      const routes: Array<{ path: string; back: string }> = [
        { path: "/games/ante-up-sudoku", back: ".floor-back" },
        { path: "/games/chess", back: ".floor-back" },
        { path: "/collection", back: ".collection-back" },
        { path: "/leaderboard", back: ".leaderboard-back" },
        { path: "/legal/terms", back: ".legal-page-back" },
        { path: "/store", back: ".support-panel-back" },
      ];
      for (const route of routes) {
        await page.goto(route.path);
        const back = page.locator(route.back).first();
        await expect(back, `${route.path}: ${route.back} never became visible`).toBeVisible();
        const box = await back.boundingBox();
        if (!box) throw new Error(`${route.path}: no bounding box for ${route.back}`);
        expect(box.y, `${route.path}: back link starts inside the status bar strip`)
          .toBeGreaterThanOrEqual(PORTRAIT.top - 0.5);
      }
    } finally {
      await context.close();
    }
  });

  test("a landscape phone keeps its side insets clear", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 844, height: 390 } });
    await withInsets(context, LANDSCAPE);
    try {
      await context.request.post("/api/profile");
      const response = await context.request.post("/api/games", {
        data: { name: "Inset QA wide", isPrivate: true, tier: "1k", buyIn: 1000 },
      });
      expect(response.ok(), await response.text()).toBe(true);
      const payload = await response.json();
      const page = await context.newPage();
      await page.goto(`/?table=${payload.game.id}`);
      await page.getByRole("button", { name: "Play as guest" }).click();
      await expect(page.locator(".poker-table-wrap")).toBeVisible();

      const viewport = page.viewportSize()!;
      const boxes = await collect(page, ".game-header > *, .action-slot-controls > *");
      const intruding = boxes.filter((b) =>
        b.left < LANDSCAPE.left - 0.5 || b.right > viewport.width - LANDSCAPE.right + 0.5);
      expect(intruding.map((b) => b.name)).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
