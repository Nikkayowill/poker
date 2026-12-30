import { describe, expect, it } from "vitest";
import { awakeAt, bedtimeAt, brightness, daylightAt, easedTowards, mixLight, WEATHER_TURN_MS, indoorDaylightAt, indoorOvercastAt, lightsAt, litLevel, overcastAt, ownHours } from "./daylight";

describe("the light through a day", () => {
  it("warms toward sunset and is at its coolest at night", () => {
    const noon = daylightAt(12);
    const sunset = daylightAt(18.4);
    const night = daylightAt(23);
    expect(sunset.r - sunset.b).toBeGreaterThan(noon.r - noon.b);
    expect(night.b).toBeGreaterThan(night.r);
    expect(noon.lamps).toBe(0);
    expect(night.lamps).toBe(1);
  });

  it("never jumps from one quarter hour to the next", () => {
    for (let hour = 0; hour < 24; hour += 0.25) {
      expect(Math.abs(brightness(daylightAt(hour + 0.25)) - brightness(daylightAt(hour)))).toBeLessThan(0.08);
    }
  });

  it("is dimmer and cooler under rain, with the lamps already lit", () => {
    const noon = daylightAt(12);
    const rainy = overcastAt(noon);
    expect(brightness(rainy)).toBeLessThan(brightness(noon));
    expect(rainy.b - rainy.r).toBeGreaterThan(noon.b - noon.r);
    expect(rainy.lamps).toBeGreaterThan(0);
    // Night rain keeps every lamp fully on.
    expect(overcastAt(daylightAt(23)).lamps).toBe(1);
  });

  it("is lamplit indoors at night: dimmer than by day and warm, where the yard outside is blue", () => {
    const room = indoorDaylightAt(23);
    expect(room.r).toBeGreaterThan(room.b);
    expect(brightness(room)).toBeLessThan(brightness(indoorDaylightAt(12)));
    expect(brightness(room)).toBeGreaterThan(brightness(daylightAt(23)));
  });
});

describe("a town lighting up", () => {
  it("has each light come on at its own moment, the same one every evening", () => {
    const wakes = [
      [10, 20],
      [300, 44],
      [812, 380],
      [1700, 684],
      [96, 1340],
    ].map(([x, y]) => lightsAt(x, y, 0.12, 0.6));
    for (const wake of wakes) {
      expect(wake).toBeGreaterThanOrEqual(0.12);
      expect(wake).toBeLessThanOrEqual(0.6);
    }
    expect(new Set(wakes.map((wake) => wake.toFixed(2))).size).toBeGreaterThan(3);
    expect(lightsAt(300, 44, 0.12, 0.6)).toBe(wakes[1]);
  });

  it("is dark before its moment, lit soon after, and every light is on by nightfall", () => {
    expect(litLevel(0.2, 0.4)).toBe(0);
    expect(litLevel(0.47, 0.4)).toBeGreaterThan(0);
    expect(litLevel(0.47, 0.4)).toBeLessThan(1);
    expect(litLevel(0.6, 0.4)).toBe(1);
    expect(litLevel(1, 0.6)).toBe(1);
    expect(litLevel(0, 0.12)).toBe(0);
  });
});

describe("street lamps switching on", () => {
  it("leaves alone what is only out by day", () => {
    expect(ownHours([6, 19], 848, 616)).toEqual([6, 19]);
  });

  it("has each night fitting come on a little late and go off a little early, never all at once", () => {
    const lamps = [
      [1670, 657],
      [1296, 640],
      [320, 862],
      [806, 1326],
    ].map(([x, y]) => ownHours([18, 7], x, y));
    for (const [on, off] of lamps) {
      expect(on).toBeGreaterThanOrEqual(18);
      expect(on).toBeLessThanOrEqual(18.75);
      expect(off).toBeLessThanOrEqual(7);
      expect(off).toBeGreaterThanOrEqual(6.5);
    }
    expect(new Set(lamps.map(([on]) => on.toFixed(2))).size).toBeGreaterThan(2);
  });
});

describe("a room on a wet day", () => {
  it("is a shade dimmer with the lamps on, and no darker at night than it was", () => {
    const dry = indoorDaylightAt(12);
    const wet = indoorOvercastAt(dry);
    expect(brightness(wet)).toBeLessThan(brightness(dry));
    expect(brightness(wet)).toBeGreaterThan(brightness(dry) * 0.9);
    expect(wet.lamps).toBeGreaterThan(dry.lamps);
    expect(indoorOvercastAt(indoorDaylightAt(23)).lamps).toBe(1);
  });
});

describe("a town going to bed", () => {
  const rooms = Array.from({ length: 300 }, (_, i) => bedtimeAt(100 + i * 37, 200 + i * 53));

  it("sends most rooms to bed late in the evening and has them up before breakfast", () => {
    for (const room of rooms) {
      if (!room) continue;
      expect(room.bed).toBeGreaterThanOrEqual(22.5);
      expect(room.bed).toBeLessThanOrEqual(25.5);
      expect(room.rise).toBeGreaterThanOrEqual(5);
      expect(room.rise).toBeLessThanOrEqual(6.5);
    }
  });

  it("leaves a few lights on all night, so the town is never wholly dark", () => {
    const owls = rooms.filter((room) => room === null).length;
    expect(owls).toBeGreaterThan(20);
    expect(owls).toBeLessThan(90);
    expect(awakeAt(3, null)).toBe(1);
  });

  it("has a room lit in the evening, dark in the small hours and lit again once it is up", () => {
    const room = { bed: 23.5, rise: 5.5 };
    expect(awakeAt(20, room)).toBe(1);
    expect(awakeAt(23.4, room)).toBe(1);
    expect(awakeAt(23.54, room)).toBeGreaterThan(0);
    expect(awakeAt(23.54, room)).toBeLessThan(1);
    expect(awakeAt(0.5, room)).toBe(0);
    expect(awakeAt(3, room)).toBe(0);
    expect(awakeAt(5.4, room)).toBe(0);
    expect(awakeAt(6, room)).toBe(1);
    expect(awakeAt(12, room)).toBe(1);
  });

  it("handles a bedtime after midnight", () => {
    const late = { bed: 25, rise: 6 };
    expect(awakeAt(0.5, late)).toBe(1);
    expect(awakeAt(1.5, late)).toBe(0);
  });
});

describe("the weather turning", () => {
  it("brings rain on over a few seconds and clears it the same way, without overshooting", () => {
    let level = 0;
    for (let ms = 0; ms < WEATHER_TURN_MS / 2; ms += 50) level = easedTowards(level, true, 50, WEATHER_TURN_MS);
    expect(level).toBeCloseTo(0.5);
    for (let ms = 0; ms < WEATHER_TURN_MS; ms += 50) level = easedTowards(level, true, 50, WEATHER_TURN_MS);
    expect(level).toBe(1);
    for (let ms = 0; ms < WEATHER_TURN_MS * 2; ms += 50) level = easedTowards(level, false, 50, WEATHER_TURN_MS);
    expect(level).toBe(0);
  });

  it("passes through every light between a clear noon and a wet one", () => {
    const clear = daylightAt(12);
    const wet = overcastAt(clear);
    expect(mixLight(clear, wet, 0)).toEqual(clear);
    expect(mixLight(clear, wet, 1)).toEqual(wet);
    const half = mixLight(clear, wet, 0.5);
    expect(brightness(half)).toBeLessThan(brightness(clear));
    expect(brightness(half)).toBeGreaterThan(brightness(wet));
  });
});
