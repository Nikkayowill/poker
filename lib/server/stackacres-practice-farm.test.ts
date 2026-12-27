import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ client: vi.fn<() => object | null>(() => null) }));
vi.mock("./supabase-admin", () => ({ adminClient: db.client }));

import { GET } from "@/app/api/dev/practice-farm/route";
import { growDayAt } from "@/lib/stackacres/clock";
import { calendar } from "@/lib/stackacres/regional";
import { ensureProfile } from "./profile-store";
import { makePracticeFarm, nextSpring } from "./stackacres-practice-farm";
import { careForStackAcresAnimal, pairStackAcresAnimalsFor, readStackAcres } from "./stackacres-service";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("STACKACRES_PRACTICE", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
  db.client.mockReturnValue(null);
});

it.each([
  ["production", "1", false],
  ["development", "", false],
  ["development", "1", true],
])("is not there under %s with flag %s and database %s", async (env, flag, hasDb) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("STACKACRES_PRACTICE", flag);
  db.client.mockReturnValue(hasDb ? {} : null);
  expect((await GET()).status).toBe(404);
  await expect(makePracticeFarm(new Date())).rejects.toThrow(/no database/);
});

it("stocks a farm where every animal stands somewhere, and hens pair in spring", async () => {
  const spring = new Date(nextSpring(Date.UTC(2026, 11, 27, 15)));
  expect(calendar(growDayAt(spring.getTime(), 0))).toMatchObject({ season: 0, date: 1 });
  const token = await makePracticeFarm(spring);
  const farm = await readStackAcres(token, spring);
  expect(farm.units).toHaveLength(6);
  const herd = farm.units.filter((unit) => unit.stock !== "hen");
  expect(new Set(herd.map((unit) => `${unit.mapTx},${unit.mapTy}`)).size).toBe(4);
  expect(herd.every((unit) => unit.mapTx != null && unit.mapTy != null)).toBe(true);
  expect((await ensureProfile(token)).goldBalance).toBeGreaterThan(300_000);
  const [a, b] = farm.units.filter((unit) => unit.stock === "hen");
  for (const hen of [a, b]) await careForStackAcresAnimal(token, hen.id, spring);
  const paired = await pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, spring);
  expect(paired.herd?.animals.filter((animal) => animal.expecting)).toHaveLength(1);
});
