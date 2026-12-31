import { expect, it } from "vitest";
import { SHIFT_GUARD_MS, shiftGuard } from "./shift-guard";

it("ignores the second half of a double tap after the list moves, then listens again", () => {
  let at = 1000;
  const guard = shiftGuard(() => at);
  expect(guard.settling()).toBe(false);
  guard.moved();
  at += SHIFT_GUARD_MS - 1;
  expect(guard.settling()).toBe(true);
  at += 1;
  expect(guard.settling()).toBe(false);
});

it("starts again when the server answers late", () => {
  let at = 0;
  const guard = shiftGuard(() => at);
  guard.moved();
  at = SHIFT_GUARD_MS + 200;
  guard.moved();
  at += 100;
  expect(guard.settling()).toBe(true);
});
