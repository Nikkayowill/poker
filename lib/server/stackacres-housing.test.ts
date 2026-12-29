import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { CITY_HOMES, RENT_HOUR_MS, HOURLY_RENT, RENT_HOLDS_HOURS, HOME_PRICE } from "@/lib/stackacres/housing";
import * as wallet from "./profile-store";
import { adjustGold, ensureProfile } from "./profile-store";
import { readCityHomes } from "./stackacres-housing-store";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { buyStackAcresHome, settleStackAcresRent } from "./stackacres-service";

describe("affordable housing", () => {
  it("allows the full city portfolio and credits one hour per home", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await advanceStackAcresRevival(profile.id, "shelter", 0);
    await adjustGold(profile.id, CITY_HOMES.length * HOME_PRICE - profile.goldBalance);
    const start = new Date("2026-12-28T12:00:00Z");
    for (const home of CITY_HOMES) await buyStackAcresHome(token, home, start);
    expect((await ensureProfile(token)).goldBalance).toBe(0);
    expect((await readCityHomes(profile.id)).cityHomes.sort()).toEqual([...CITY_HOMES].sort());
    const after = new Date(start.getTime() + RENT_HOUR_MS);
    expect((await settleStackAcresRent(token, after)).rentPaid).toBe(CITY_HOMES.length * HOURLY_RENT);
    expect((await settleStackAcresRent(token, after)).rentPaid).toBe(0);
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
    expect((await readCityHomes(profile.id)).cityHomes).toEqual([]);
  });

  it("deposits offline rent once, preserving staggered partial hours and ignoring early requests", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 2 * HOME_PRICE - profile.goldBalance);
    await advanceStackAcresRevival(profile.id, "shelter", 0);
    const at = (hours: number) => new Date(Date.UTC(2026, 11, 23) + hours * RENT_HOUR_MS);
    await buyStackAcresHome(token, "gus", at(0));
    await buyStackAcresHome(token, "mabel", at(0.5));
    const collect = (hours: number) => settleStackAcresRent(token, at(hours));
    expect((await collect(0.99)).rentPaid).toBe(0);
    const simultaneous = await Promise.all([collect(48.25), collect(48.25)]);
    expect(simultaneous.map(r => r.rentPaid).sort((a, b) => a - b)).toEqual([0, 2 * RENT_HOLDS_HOURS * HOURLY_RENT]);
    expect((await ensureProfile(token)).goldBalance).toBe(48 * HOURLY_RENT);
    expect((await collect(48.49)).rentDueMs).toBe(at(48.5).getTime());
    const next = await collect(48.5);
    expect(next.rentPaid).toBe(HOURLY_RENT);
    expect(next.profile.goldBalance).toBe(49 * HOURLY_RENT);
    expect(next.rentDueMs).toBe(at(49).getTime());
    expect((await collect(1)).rentPaid).toBe(0);
  });

  it("resumes a paid purchase or rent credit after the wallet response is lost", async () => {
    const token = randomUUID();
    const profile = await ensureProfile(token);
    await adjustGold(profile.id, 2 * HOME_PRICE - profile.goldBalance);
    await advanceStackAcresRevival(profile.id, "shelter", 0);
    const start = Date.UTC(2026, 11, 23);
    const buy = () => buyStackAcresHome(token, "gus", new Date(start));
    const collect = (hours: number) => settleStackAcresRent(token, new Date(start + hours * RENT_HOUR_MS));
    const { spendConfirmedGoldByProfile, creditGoldByProfileLedgered } = wallet;
    try {
      vi.spyOn(wallet, "spendConfirmedGoldByProfile").mockImplementationOnce(async (...args) => {
        await spendConfirmedGoldByProfile(...args);
        throw new Error("Lost response");
      });
      await expect(buy()).rejects.toThrow("Lost response");
      expect((await readCityHomes(profile.id)).cityHomes).toEqual([]);
      expect((await buy()).profile.goldBalance).toBe(HOME_PRICE);

      vi.spyOn(wallet, "creditGoldByProfileLedgered").mockImplementationOnce(async (...args) => {
        await creditGoldByProfileLedgered(...args);
        throw new Error("Lost response");
      });
      await expect(collect(2)).rejects.toThrow("Lost response");
      expect((await collect(5)).rentPaid).toBe(0);
      expect((await collect(5)).rentPaid).toBe(3 * HOURLY_RENT);
      expect((await ensureProfile(token)).goldBalance).toBe(HOME_PRICE + 5 * HOURLY_RENT);
    } finally {
      vi.restoreAllMocks();
    }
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
    expect((await readCityHomes((await ensureProfile(randomUUID())).id)).cityHomes).toEqual([]);
  });
});
