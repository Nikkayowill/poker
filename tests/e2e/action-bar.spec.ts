import { expect, test, type Page } from "./fixtures";

async function openTable(page: Page, request: Page["request"]) {
  await request.post("/api/profile");
  const response = await request.post("/api/games", {
    data: { name: "Action QA", isPrivate: true, tier: "1k", buyIn: 1000 },
  });
  expect(response.ok()).toBe(true);
  const { game } = await response.json();
  await page.goto(`/?table=${game.id}`);
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(page.locator(".poker-table-wrap")).toBeVisible();
}

async function waitForMyTurn(page: Page) {
  await expect(page.locator(".action-bar-your-turn")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".action-slot-controls button").first()).toBeEnabled();
}

const controls = (page: Page) => page.locator(".action-slot-controls button");

test("the three decisions keep their slots whatever is legal", async ({ page }) => {
  await openTable(page, page.request);

  await expect(controls(page)).toHaveCount(3);

  await waitForMyTurn(page);
  await expect(controls(page)).toHaveCount(3);

  const labels = await controls(page).allTextContents();
  expect(labels[0]).toContain("Fold");
  expect(labels[1]).toMatch(/Check|Call/);
  expect(labels[2]).toMatch(/Bet \/ Raise|All in/);
});

test("opening the raise controls does not move the buttons", async ({ page }) => {
  await openTable(page, page.request);
  await waitForMyTurn(page);

  const before = await controls(page).evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width) };
    }),
  );

  const raise = controls(page).nth(2);
  if (await raise.getAttribute("aria-expanded")) {
    await raise.click();
    await expect(page.locator(".raise-drawer")).toBeVisible();

    const paintedAtCentre = await page.locator(".raise-drawer").evaluate((drawer) => {
      const box = drawer.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return Boolean(hit && drawer.contains(hit));
    });
    expect(paintedAtCentre).toBe(true);

    const after = await controls(page).evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width) };
      }),
    );
    expect(after).toEqual(before);
  }
});

test("D1: the nameplate stays above the controls at 390x844, raise open", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await openTable(page, context.request as unknown as Page["request"]);
    await waitForMyTurn(page);

    const raise = controls(page).nth(2);
    if (await raise.getAttribute("aria-expanded")) {
      await raise.click();
      await expect(page.locator(".raise-drawer")).toBeVisible();
    }

    const plate = await page.locator(".seat-mine .seat-plate").boundingBox();
    const bar = await page.locator(".action-bar").boundingBox();
    expect(plate).not.toBeNull();
    expect(bar).not.toBeNull();
    expect(plate!.y + plate!.height).toBeLessThanOrEqual(bar!.y);

    expect(bar!.y + bar!.height).toBeLessThanOrEqual(844);
  } finally {
    await context.close();
  }
});
