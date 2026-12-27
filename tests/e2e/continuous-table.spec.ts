import { expect, test } from "./fixtures";

test("a table deals the next hand on its own, with no player input", async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext();
  try {
    await context.request.post("/api/profile");

    const created = await context.request.post("/api/games", {
      data: { name: "Loop QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(created.ok()).toBe(true);
    const gameId = (await created.json()).game.id as string;

    const page = await context.newPage();
    await page.goto(`/?table=${gameId}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();

    const snapshot = async () => {
      const response = await context.request.get(`/api/games/${gameId}`);
      return (await response.json()).game as {
        status: string;
        handNumber: number;
        nextHandAt: string | null;
      };
    };

    const until = async (
      predicate: (game: Awaited<ReturnType<typeof snapshot>>) => boolean,
      budgetMs: number,
    ) => {
      const deadline = Date.now() + budgetMs;
      let latest = await snapshot();
      while (Date.now() < deadline) {
        if (predicate(latest)) return latest;
        await page.waitForTimeout(500);
        latest = await snapshot();
      }
      return latest;
    };

    const foldButton = page.getByRole("button", { name: "Fold" });
    await expect(foldButton).toBeEnabled({ timeout: 30_000 });
    await foldButton.click();

    const completed = await until((game) => game.status === "complete", 90_000);
    expect(completed.status).toBe("complete");
    expect(completed.nextHandAt).not.toBeNull();
    const finishedHand = completed.handNumber;

    const dealt = await until(
      (game) => game.handNumber > finishedHand && game.status === "playing",
      30_000,
    );
    expect(dealt.handNumber).toBeGreaterThan(finishedHand);
    expect(dealt.status).toBe("playing");
    expect(dealt.nextHandAt).toBeNull();
  } finally {
    await context.close();
  }
});
