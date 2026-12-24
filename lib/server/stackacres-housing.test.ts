import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CITY_HOMES, HOME_PRICE } from "@/lib/stackacres/housing";
import city from "@/public/stackacres-td/areas/city/area.json";
import { adjustGold, ensureProfile } from "./profile-store";
import { readCityHomes } from "./stackacres-housing-store";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { buyStackAcresHome } from "./stackacres-service";

describe("affordable housing", () => {
  it("lists every city home and its door", () => {
    expect(city.props.flatMap(p => p.tag?.startsWith("home:") ? [p.tag.slice(5)] : []).sort()).toEqual([...CITY_HOMES].sort());
    for (const id of CITY_HOMES) expect(city.zones.some(z => z.tag === `door:${id}`)).toBe(true);
  });

  it("rejects unknown, locked and unaffordable homes without charging", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, HOME_PRICE - 1 - profile.goldBalance);
    await expect(buyStackAcresHome(token, "gym")).rejects.toThrow(/Unknown/);
    await expect(buyStackAcresHome(token, "gus")).rejects.toThrow(/shelter/);
    await advanceStackAcresRevival(profile.id, "shelter", 0);
    await expect(buyStackAcresHome(token, "gus")).rejects.toThrow(/Gold/);
    expect((await ensureProfile(token)).goldBalance).toBe(HOME_PRICE - 1);
    expect(await readCityHomes(profile.id)).toEqual([]);
  });

  it("charges once across competing purchases and keeps multiple homes per farmer", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 2 * HOME_PRICE - profile.goldBalance);
    await advanceStackAcresRevival(profile.id, "shelter", 0);
    const results = await Promise.allSettled([buyStackAcresHome(token, "gus"), buyStackAcresHome(token, "gus")]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect((await ensureProfile(token)).goldBalance).toBe(HOME_PRICE);
    await expect(buyStackAcresHome(token, "gus")).rejects.toThrow(/already/);
    expect((await buyStackAcresHome(token, "mabel")).cityHomes).toEqual(["gus", "mabel"]);
    expect((await ensureProfile(token)).goldBalance).toBe(0);
    expect(await readCityHomes((await ensureProfile(randomUUID())).id)).toEqual([]);
  });
});
