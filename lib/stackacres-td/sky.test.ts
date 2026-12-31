import { describe, expect, it } from "vitest";
import { calendar } from "../stackacres/regional";
import { forecast } from "../stackacres/weather";
import { brightness, daylightAt } from "./daylight";
import { breathShows, fallOf, gloomOf, groundIsDusty, insectsAbout, mistiness, sunHour, skyMark, smokeRate, frostLying, gradedLight, leafFallRate, leafTint, lyingAfter, readSkyKey, skyKey, skyOf, sunStrength } from "./sky";

describe("the sky the forecast gives", () => {
  it("is rain, a storm or snow on a wet day, by what the forecast calls it and how cold it is", () => {
    expect(skyOf(true, { temperature: 12, condition: "Rain" })).toBe("rain");
    expect(skyOf(true, { temperature: 12, condition: "Storm" })).toBe("storm");
    expect(skyOf(true, { temperature: -2, condition: "Frost" })).toBe("snow");
    expect(skyOf(true, { temperature: 0, condition: "Frost" })).toBe("snow");
  });

  it("is frost, heat or fair on a dry one", () => {
    expect(skyOf(false, { temperature: -3, condition: "Frost" })).toBe("frost");
    expect(skyOf(false, { temperature: 33, condition: "Heatwave" })).toBe("heat");
    expect(skyOf(false, { temperature: 15, condition: "Fair" })).toBe("fair");
  });

  it("never shows rain the server did not send, whatever the forecast says", () => {
    expect(skyOf(false, { temperature: 12, condition: "Storm" })).toBe("fair");
    expect(skyOf(false, { temperature: 12, condition: "Rain" })).toBe("fair");
  });

  it("takes every day of a real year without a sky it does not know", () => {
    const seen = new Set<string>();
    for (let day = 0; day < 560; day += 1) {
      const today = forecast("a-farm", day);
      seen.add(skyOf(today.rain, today));
    }
    for (const sky of seen) expect(["fair", "rain", "storm", "snow", "frost", "heat"]).toContain(sky);
    expect(seen.has("fair")).toBe(true);
    expect(seen.has("rain")).toBe(true);
  });

  it("goes to the map as one word and comes back whole", () => {
    expect(readSkyKey(skyKey("storm", 2, "snow"))).toEqual({ sky: "storm", season: 2, before: "snow" });
    expect(readSkyKey(skyKey("fair", calendar(30).season))).toEqual({ sky: "fair", season: 2, before: "fair" });
    expect(readSkyKey("storm:1")).toEqual({ sky: "storm", season: 1, before: "fair" });
    expect(readSkyKey("hail:9:sleet")).toEqual({ sky: "fair", season: 0, before: "fair" });
    expect(readSkyKey("")).toEqual({ sky: "fair", season: 0, before: "fair" });
  });
});

describe("what falls", () => {
  it("is the very same thing each time it is asked for, so a change can be seen", () => {
    for (const sky of ["rain", "storm", "snow"] as const) expect(fallOf(sky)).toBe(fallOf(sky));
    expect(fallOf("rain")).not.toBe(fallOf("storm"));
  });

  it("is nothing from a dry sky", () => {
    for (const sky of ["fair", "frost", "heat"] as const) expect(fallOf(sky)).toBeNull();
  });

  it("is harder, faster and more slanted in a storm than in rain", () => {
    const rain = fallOf("rain")!;
    const storm = fallOf("storm")!;
    expect(storm.density).toBeGreaterThan(rain.density);
    expect(storm.speed).toBeGreaterThan(rain.speed);
    expect(Math.abs(storm.slant)).toBeGreaterThan(Math.abs(rain.slant));
    expect(storm.cloud).toBeGreaterThan(rain.cloud);
    expect(storm.gusts).toBeGreaterThan(0);
    expect(rain.gusts).toBe(0);
  });

  it("leaves puddles after rain or a storm, drifts after snow and nothing after a dry day", () => {
    expect(lyingAfter("rain")).toBe("puddle");
    expect(lyingAfter("storm")).toBe("puddle");
    expect(lyingAfter("snow")).toBe("drift");
    for (const sky of ["fair", "frost", "heat"] as const) expect(lyingAfter(sky)).toBeNull();
  });

  it("is slow and sparse and lies in drifts when it is snow", () => {
    const snow = fallOf("snow")!;
    expect(snow.kind).toBe("snow");
    expect(snow.speed).toBeLessThan(fallOf("rain")!.speed / 4);
    expect(snow.lies).toBe("drift");
    expect(fallOf("rain")!.lies).toBe("puddle");
  });
});

describe("the cast of the light", () => {
  const noon = daylightAt(12);

  it("leaves a fair spring day exactly as it was", () => {
    expect(gradedLight(noon, "fair", 0)).toEqual(noon);
  });

  it("is warmer in autumn and colder in winter, by a few parts in a hundred", () => {
    const autumn = gradedLight(noon, "fair", 2);
    const winter = gradedLight(noon, "fair", 3);
    expect(autumn.r - autumn.b).toBeGreaterThan(noon.r - noon.b);
    expect(winter.r - winter.b).toBeLessThan(noon.r - noon.b);
    for (const light of [autumn, winter]) expect(brightness(light)).toBeGreaterThan(brightness(noon) * 0.93);
  });

  it("is darker under a storm and never past white under snow", () => {
    expect(brightness(gradedLight(noon, "storm", 1))).toBeLessThan(brightness(noon));
    const snow = gradedLight(noon, "snow", 3);
    for (const channel of [snow.r, snow.g, snow.b]) expect(channel).toBeLessThanOrEqual(1);
  });

  it("leaves the lamps to the hour", () => {
    expect(gradedLight(daylightAt(23), "storm", 3).lamps).toBe(1);
  });

  it("has hard shafts in a heatwave and thin ones in winter", () => {
    expect(sunStrength("heat", 1)).toBeGreaterThan(1);
    expect(sunStrength("fair", 3)).toBeLessThan(1);
    expect(sunStrength("fair", 0)).toBe(1);
  });
});

describe("the small signs of the season", () => {
  it("sheds leaves in autumn and few in winter", () => {
    expect(leafFallRate(2)).toBeGreaterThan(leafFallRate(0));
    expect(leafFallRate(3)).toBeLessThan(leafFallRate(0));
  });

  it("tears more leaves off in a storm, and turns them gold in autumn", () => {
    expect(leafFallRate(0, "storm")).toBeGreaterThan(leafFallRate(0));
    expect(leafFallRate(2, "storm")).toBeGreaterThan(leafFallRate(2));
    expect(leafTint(0)).toBeNull();
    expect(leafTint(1)).toBeNull();
    expect(leafTint(2)).not.toBeNull();
    expect(leafTint(3)).not.toBe(leafTint(2));
  });

  it("lays frost from before dawn to mid-morning on a cold day, and on no other", () => {
    expect(frostLying("frost", 6)).toBe(1);
    expect(frostLying("snow", 7)).toBe(1);
    expect(frostLying("frost", 9.25)).toBeCloseTo(0.5);
    expect(frostLying("frost", 12)).toBe(0);
    expect(frostLying("frost", 23)).toBe(0);
    expect(frostLying("fair", 6)).toBe(0);
    expect(frostLying("rain", 6)).toBe(0);
  });

  it("shows breath in the cold", () => {
    expect(breathShows("frost")).toBe(true);
    expect(breathShows("snow")).toBe(true);
    expect(breathShows("rain")).toBe(false);
  });
});

describe("how dark a wet day is", () => {
  it("lights more lamps in a storm than in rain, and fewer under snow", () => {
    expect(gloomOf("storm")).toBeGreaterThan(gloomOf("rain"));
    expect(gloomOf("snow")).toBeLessThan(gloomOf("rain"));
  });
});

describe("the chimneys", () => {
  it("smoke hardest in the cold, least in summer, and not at all in a heatwave", () => {
    expect(smokeRate("frost", 3)).toBeGreaterThan(smokeRate("fair", 3));
    expect(smokeRate("fair", 3)).toBeGreaterThan(smokeRate("fair", 0));
    expect(smokeRate("fair", 1)).toBeLessThan(smokeRate("fair", 0));
    expect(smokeRate("heat", 1)).toBe(0);
  });
});

describe("the mark on the farm clock", () => {
  it("is the sun by day and the moon by night when nothing is falling", () => {
    expect(skyMark("fair", false)).toBe("sun");
    expect(skyMark("fair", true)).toBe("moon");
  });

  it("shows what is falling at any hour", () => {
    for (const sky of ["rain", "storm", "snow"] as const) {
      expect(skyMark(sky, false)).toBe(sky);
      expect(skyMark(sky, true)).toBe(sky);
    }
  });

  it("marks frost and heat by day and gives way to the moon at night", () => {
    expect(skyMark("frost", false)).toBe("frost");
    expect(skyMark("heat", false)).toBe("heat");
    expect(skyMark("frost", true)).toBe("moon");
    expect(skyMark("heat", true)).toBe("moon");
  });
});

describe("dust underfoot", () => {
  it("rises only when the ground has baked in a heatwave", () => {
    expect(groundIsDusty("heat")).toBe(true);
    for (const sky of ["fair", "rain", "storm", "snow", "frost"] as const) expect(groundIsDusty(sky)).toBe(false);
  });
});

describe("the length of the day", () => {
  const lamps = (hour: number, season: number) => daylightAt(sunHour(hour, season)).lamps;

  it("leaves spring exactly as the clock has it", () => {
    for (const hour of [0, 5.5, 12, 18.4, 23.9]) expect(sunHour(hour, 0)).toBeCloseTo(hour);
  });

  it("keeps noon at noon and midnight dark in every season", () => {
    for (const season of [0, 1, 2, 3]) {
      expect(sunHour(12, season)).toBe(12);
      expect(lamps(0, season)).toBe(1);
      expect(lamps(23.99, season)).toBe(1);
      expect(lamps(12, season)).toBe(0);
    }
  });

  it("brings dusk on sooner in winter and holds it off in summer", () => {
    expect(lamps(18, 3)).toBeGreaterThan(lamps(18, 0));
    expect(lamps(19.5, 1)).toBeLessThan(lamps(19.5, 0));
    expect(lamps(7, 3)).toBeGreaterThan(lamps(7, 0));
  });

  it("never jumps: a minute on the clock is a small step of light", () => {
    for (const season of [1, 2, 3]) {
      for (let hour = 0; hour < 24; hour += 1 / 60) {
        expect(Math.abs(lamps(hour + 1 / 60, season) - lamps(hour, season))).toBeLessThan(0.05);
      }
    }
  });
});

describe("morning mist through the year", () => {
  it("is heaviest in autumn and thinnest in summer", () => {
    expect(mistiness(2)).toBeGreaterThan(mistiness(0));
    expect(mistiness(1)).toBeLessThan(mistiness(0));
    expect(mistiness(0)).toBe(1);
  });
});

describe("insects through the year", () => {
  it("crowds the spring with butterflies and the summer nights with fireflies", () => {
    expect(insectsAbout(0).butterflies).toBeGreaterThan(insectsAbout(1).butterflies);
    expect(insectsAbout(1).fireflies).toBeGreaterThan(insectsAbout(0).fireflies);
    expect(insectsAbout(2).butterflies).toBeLessThan(insectsAbout(1).butterflies);
    expect(insectsAbout(3)).toEqual({ butterflies: 0, fireflies: 0 });
  });
});
