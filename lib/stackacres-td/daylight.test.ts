import { describe, expect, it } from "vitest";
import { brightness, daylightAt, overcastAt } from "./daylight";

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
});
