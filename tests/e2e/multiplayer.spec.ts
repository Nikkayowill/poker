import { expect, test, type BrowserContext, type Page } from "./fixtures";

type Snapshot = {
  id: string;
  version: number;
  handNumber: number;
  status: "playing" | "complete";
  street: string;
  currentPlayer: number | null;
  pot: number;
  community: unknown[];
  log: unknown[];
  legalActions: {
    canFold: boolean;
    canCheck: boolean;
    canCall: boolean;
    canRaise: boolean;
    canAllIn: boolean;
    minRaiseTo: number;
  } | null;
  seats: Array<{
    position: number;
    stack: number;
    isMine: boolean;
    isCurrent: boolean;
    holeCards: unknown[];
  }>;
};

const stacks = (game: Snapshot) => game.seats.reduce((sum, seat) => sum + seat.stack, 0);

async function readGame(context: BrowserContext, id: string): Promise<Snapshot> {
  const response = await context.request.get(`/api/games/${id}`);
  expect(response.ok()).toBe(true);
  return (await response.json()).game as Snapshot;
}

async function assertFixedActionBar(page: Page) {
  const actionBar = page.locator(".action-bar");
  await expect(actionBar).toBeVisible();
  const box = await actionBar.boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
}

async function continueAsGuest(page: Page) {
  await expect(page.locator(".account-entry-page")).toBeVisible();
  await page.getByRole("button", { name: "Play as guest" }).click();
}

test("six isolated players keep private cards, action order, layout, pot, and refresh state", async ({ browser }) => {
  const contexts: BrowserContext[] = [];
  try {
    for (let index = 0; index < 7; index += 1) {
      contexts.push(await browser.newContext({
        viewport: index === 1 ? { width: 844, height: 390 } : { width: 1440, height: 800 },
      }));
    }

    await contexts[0].request.post("/api/profile");
    const hostResponse = await contexts[0].request.post("/api/games", {
      data: { name: "Host", isPrivate: true },
    });
    expect(hostResponse.ok()).toBe(true);
    const hosted = await hostResponse.json();
    const id = hosted.game.id as string;
    const code = hosted.game.roomCode as string;

    const outsiderRead = await contexts[6].request.get(`/api/games/${id}`);
    expect(outsiderRead.status()).toBe(403);

    for (let index = 1; index < 6; index += 1) {
      // Everyone seated folds on their turn, so the hand moves on and a bot's seat comes free.
      await expect.poll(async () => {
        const joined = await contexts[index].request.post("/api/games/join", {
          data: { code, name: `Player ${index + 1}` },
        });
        if (joined.ok()) return true;
        for (const seated of contexts.slice(0, index)) {
          await seated.request.post(`/api/games/${id}/actions`, { data: { type: "fold" } });
        }
        return false;
      }, { timeout: 60_000, intervals: [2_000] }).toBe(true);
    }

    const fullTableAttempt = await contexts[6].request.post("/api/games/join", {
      data: { code, name: "Seventh Player" },
    });
    expect(fullTableAttempt.status()).toBe(409);

    const pages: Page[] = [];
    for (let index = 0; index < 6; index += 1) {
      const page = await contexts[index].newPage();
      pages.push(page);
      await page.goto(`/?table=${id}`);
      await continueAsGuest(page);
      await expect(page.locator(".poker-table-wrap")).toBeVisible();
      const mine = page.locator(".player-seat:has(.you-chip)");
      await expect(mine.locator(".own-cards .playing-card")).toHaveCount(2);
      await expect(mine.locator(".own-cards .card-back")).toHaveCount(0);
      await expect(page.locator(".player-seat:not(:has(.you-chip)) .seat-cards .card-back")).toHaveCount(10);
      await assertFixedActionBar(page);
    }

    const beforeRefresh = await readGame(contexts[1], id);
    const beforeMine = beforeRefresh.seats.find((seat) => seat.isMine)!;
    await pages[1].reload();
    await expect(pages[1].locator(".poker-table-wrap")).toBeVisible();
    const afterRefresh = await readGame(contexts[1], id);
    const afterMine = afterRefresh.seats.find((seat) => seat.isMine)!;
    expect(afterMine.position).toBe(beforeMine.position);
    expect(afterMine.stack).toBe(beforeMine.stack);
    expect(afterMine.holeCards).toEqual(beforeMine.holeCards);
    expect(afterRefresh.pot).toBe(beforeRefresh.pot);
    expect(afterRefresh.community).toEqual(beforeRefresh.community);
    expect(afterRefresh.street).toBe(beforeRefresh.street);

    // Six 1,000 buy-ins, give or take a few blinds traded with bots before everyone had a seat.
    const chipsInPlay = stacks(beforeRefresh) + beforeRefresh.pot;
    expect(Math.abs(chipsInPlay - 6_000)).toBeLessThanOrEqual(100);
    let raised = false;
    let called = false;
    let folded = false;
    let safety = 0;
    const boardSizes = new Set<number>();
    // Each newcomer takes whichever seat was free, so find out who sits where.
    const bySeat = new Map(await Promise.all(contexts.slice(0, 6).map(async (context) =>
      [(await readGame(context, id)).seats.find((seat) => seat.isMine)!.position, context] as const)));
    let state = await readGame(contexts[0], id);
    while (state.status === "playing" && safety < 60) {
      expect(state.currentPlayer).not.toBeNull();
      const actor = bySeat.get(state.currentPlayer!)!;
      const actorState = await readGame(actor, id);
      const legal = actorState.legalActions;
      expect(legal).not.toBeNull();

      let action: { type: string; amount?: number };
      if (!raised && legal!.canRaise) {
        action = { type: "raise", amount: legal!.minRaiseTo };
        raised = true;
      } else if (raised && !called && legal!.canCall) {
        action = { type: "call" };
        called = true;
      } else if (!folded) {
        action = { type: "fold" };
        folded = true;
      } else if (legal!.canCall) {
        action = { type: "call" };
      } else if (legal!.canCheck) {
        action = { type: "check" };
      } else {
        action = { type: "fold" };
      }

      const response = await actor.request.post(`/api/games/${id}/actions`, { data: action });
      expect(response.ok()).toBe(true);
      state = (await response.json()).game as Snapshot;
      boardSizes.add(state.community.length);
      safety += 1;
    }

    expect(state.status).toBe("complete");
    expect(raised).toBe(true);
    expect(called).toBe(true);
    expect(folded).toBe(true);
    expect([...boardSizes]).toEqual(expect.arrayContaining([3, 4, 5]));
    expect(state.community).toHaveLength(5);
    expect(stacks(state)).toBe(chipsInPlay);

    // Open pages normally hear about these moves over Supabase and ask for the next hand themselves.
    await expect.poll(async () => {
      await contexts[0].request.post(`/api/games/${id}/advance`);
      return (await readGame(contexts[0], id)).handNumber;
    }, { timeout: 30_000 }).toBe(state.handNumber + 1);
    await pages[0].reload();
    await assertFixedActionBar(pages[0]);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
