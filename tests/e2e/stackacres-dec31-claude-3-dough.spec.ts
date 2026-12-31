import { doughScore } from "@/lib/stackacres/bakery-hands";
import { expect, test } from "./fixtures";
import { enterFarm, grantAccess, standAt, tapSettledWorld, unlockAdmin } from "./farm";

test.use({ hasTouch: true });

for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test(`dough work says why a stroke missed and counts edge hits in full (${viewport.width}px)`, async ({ context, page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 844, height: 390 });
    const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
    await unlockAdmin(context.request);
    await grantAccess(context.request, profile.id);
    expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.localStorage.setItem("sa-ray-welcomed", "1");
    });
    expect((await context.request.post("/api/stackacres/actions", { data: { action: "begin-day" } })).ok()).toBe(true);
    await enterFarm(page);
    // Resized after the title screen, where the shared helper can match the site's own "Play" link on small screens.
    await page.setViewportSize(viewport);
    await standAt(page, "city", { x: 1728, y: 680 });
    await tapSettledWorld(page, { x: 1728, y: 624 });
    await page.getByRole("dialog", { name: "The bakery is for sale" }).getByRole("button", { name: "Work a shift" }).click();
    await page.getByRole("dialog", { name: "Restaurant manager" }).getByRole("button", { name: "I'll get to work" }).click();
    await standAt(page, "restaurant", { x: 200, y: 72 });
    await tapSettledWorld(page, { x: 192, y: 42 });

    const round = page.getByRole("dialog", { name: /^Mix: / });
    await round.getByRole("group", { name: "Recipe ingredients" }).getByRole("button", { name: "Flour +1", exact: true }).tap();
    await round.getByRole("button", { name: "Mix this batch" }).tap();
    const line = await round.locator('[aria-current="step"] span').innerText();
    await round.getByRole("button", { name: line.split(" ")[0], exact: true }).tap();
    await round.getByRole("button", { name: "Hold to pour" }).focus();
    await page.keyboard.down("Space");
    await page.waitForTimeout(Number(line.match(/(\d+)%/)![1]) * 36);
    await page.keyboard.up("Space");

    const board = round.getByRole("img", { name: /^Roll the loaf:/ });
    const status = round.getByRole("status");
    const press = async (x: number, y: number) => {
      const at = await board.evaluate((el, [x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!);
        return { x: point.x, y: point.y };
      }, [x, y]);
      await page.mouse.click(at.x, at.y);
    };
    // Swapping the hint for a correction must not move the board under the finger.
    await expect(status).toHaveText(/^Drag along each flour trail/);
    const resting = (await board.boundingBox())!;
    await press(150, 165);
    await expect(status).toHaveText("Missed. Drag through ring 1.");
    const corrected = (await board.boundingBox())!;
    expect(corrected.y).toBeCloseTo(resting.y, 0);
    expect(corrected.height).toBeCloseTo(resting.height, 0);

    // Mark 1 is at 85,60.
    await press(85, 90);
    await expect(status).toHaveText("Mark 1 comes before 3. Drag through ring 1.");
    await page.screenshot({ path: test.info().outputPath("correction.png") });
    await press(115, 60);
    await expect(status).toHaveText("Just off mark 1. Aim for its middle.");
    await expect(board).toHaveAccessibleName("Roll the loaf: 0 of 6 marks worked");
    // 21.9 from the centre: inside the ring, but 22.4 once rounded to the nearest whole point.
    await press(106.6, 63.6);
    await expect(board).toHaveAccessibleName("Roll the loaf: 1 of 6 marks worked");

    // A second finger resting on the board neither works a mark nor ends the first finger's stroke.
    const spot = (x: number, y: number) => board.evaluate((el, [x, y]) => {
      const point = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!);
      return { x: point.x, y: point.y };
    }, [x, y]);
    const first = { ...(await spot(150, 25)), id: 1 };
    const touch = await context.newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number; id: number }[]) =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints });
    await send("touchStart", [first]);
    await send("touchStart", [first, { ...(await spot(150, 160)), id: 2 }]);
    const second = { ...(await spot(215, 60)), id: 2 };
    await send("touchMove", [first, second]);
    await send("touchEnd", [second]);
    await expect(board).toHaveAccessibleName("Roll the loaf: 1 of 6 marks worked");
    const across = { ...(await spot(215, 60)), id: 1 };
    await send("touchMove", [across]);
    await expect(board).toHaveAccessibleName("Roll the loaf: 2 of 6 marks worked");
    await send("touchEnd", [across]);

    // A held key works one mark, not the whole board.
    const work = round.getByRole("button", { name: "Work next mark" });
    await work.focus();
    await page.keyboard.down("Enter");
    for (let i = 0; i < 6; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(board).toHaveAccessibleName("Roll the loaf: 3 of 6 marks worked");

    const ready = round.getByRole("button", { name: /^(Use this dough|Dough ready)/ });
    const before = (await ready.boundingBox())!;
    for (let i = 0; i < 3; i++) await work.tap();
    const spent = round.getByRole("button", { name: "All marks worked" });
    await expect(spent).toBeDisabled();
    await spent.tap({ force: true });
    await expect(ready).toBeInViewport({ ratio: 0.98 });
    const after = (await ready.boundingBox())!;
    const other = (await spent.boundingBox())!;
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(other.x + other.width).toBeLessThanOrEqual(after.x);
    expect(after.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: test.info().outputPath("dough.png") });

    const sent = page.waitForRequest((request) => request.method() === "POST" && request.postData()?.includes('"restaurant-dish-up"') === true);
    await ready.tap();
    const { presses: inputs } = (await sent).postDataJSON() as { presses: number[] };
    // [mix, pour, protocol, scoop count, ...scoops, ...x/y pairs]
    const numbers = inputs.slice(4 + inputs[3]);
    const points = Array.from({ length: numbers.length / 2 }, (_, i) => ({ x: numbers[i * 2], y: numbers[i * 2 + 1] }));
    expect(points).toHaveLength(6);
    expect(doughScore("bread", points)).toBe(1);
  });
}
