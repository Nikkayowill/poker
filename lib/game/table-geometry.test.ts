import { describe, expect, it } from "vitest";
import { isLandscapeBand, radiiForTable, seatGeometry } from "./table-geometry";

const SEATS = 6;

const IPHONE_14_LANDSCAPE = { width: 844, height: 390 };
const LANDSCAPE_PLATE = { width: 793, height: 346 };

describe("table geometry", () => {
  describe("landscape band", () => {
    it("is a short landscape window and nothing else", () => {
      expect(isLandscapeBand(IPHONE_14_LANDSCAPE)).toBe(true);
      expect(isLandscapeBand({ width: 667, height: 375 })).toBe(true);
      expect(isLandscapeBand({ width: 390, height: 844 })).toBe(false);
      expect(isLandscapeBand({ width: 1440, height: 900 })).toBe(false);
      expect(isLandscapeBand({ width: 1440, height: 480 })).toBe(true);
      expect(isLandscapeBand({ width: 400, height: 480 })).toBe(false);
      expect(isLandscapeBand({ width: 0, height: 0 })).toBe(false);
    });

    it("beats the narrow-plate ellipse rather than losing to it", () => {
      const ellipse = radiiForTable({ width: 600, height: 260 }, { width: 667, height: 375 });
      expect(ellipse.rx).toBeGreaterThan(38);
    });

    it("keeps the far seat clear of the header and the flanks clear of the bar", () => {
      const ellipse = radiiForTable(LANDSCAPE_PLATE, IPHONE_14_LANDSCAPE);
      const far = seatGeometry(3, SEATS, ellipse);
      const flank = seatGeometry(1, SEATS, ellipse);

      expect(far.y).toBeGreaterThanOrEqual(24.6);
      expect(flank.y).toBeLessThanOrEqual(72.2);
    });
  });

  it("points every seat at the pot, normalised to the seat's box", () => {
    for (const slot of [0, 1, 2, 3, 4, 5]) {
      const seat = seatGeometry(slot, SEATS);
      const before = Math.hypot(50 - seat.x, 50 - seat.y);
      const after = Math.hypot(50 - (seat.x + seat.towardPot.x), 50 - (seat.y + seat.towardPot.y));
      expect(after).toBeLessThan(before);

      const larger = Math.max(Math.abs(seat.towardPot.x), Math.abs(seat.towardPot.y));
      expect(larger).toBeCloseTo(1, 6);
    }
  });
});

describe("eight-max geometry", () => {
  const EIGHT = 8;

  it("keeps every seat a distinct place on the ring", () => {
    const seen = new Set(
      Array.from({ length: EIGHT }, (_, slot) => {
        const { x, y } = seatGeometry(slot, EIGHT);
        return `${x.toFixed(4)},${y.toFixed(4)}`;
      }),
    );
    expect(seen.size).toBe(EIGHT);
  });
});
