import { randomUUID } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

/** `CHRONO_DELOREAN_ENABLED` is read once at import, so each case resets the modules and imports again. */

interface LoadedChrono {
  CHRONO_DELOREAN_ENABLED: boolean;
  resolveChronoNow: (token: string) => Promise<Date>;
  readChronoDeloreanStatus: (token: string) => Promise<{
    enabled: boolean;
    offsetMs: number;
    realNowIso: string;
    simulatedNowIso: string;
  }>;
  setChronoDeloreanOffset: (token: string, offsetMs: number) => Promise<unknown>;
  advanceChronoDeloreanOffset: (token: string, deltaMs: number) => Promise<unknown>;
  resetChronoDeloreanOffset: (token: string) => Promise<unknown>;
  ChronoDeloreanDisabledError: new () => Error;
  ChronoDeloreanRangeError: new () => Error;
  ensureProfile: (token: string) => Promise<{ id: string }>;
}

async function loadChrono(env: { nodeEnv?: string; mode?: string }): Promise<LoadedChrono> {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", env.nodeEnv ?? "test");
  if (env.mode === undefined) {
    delete process.env.CHRONO_DELOREAN_MODE;
  } else {
    vi.stubEnv("CHRONO_DELOREAN_MODE", env.mode);
  }
  const chrono = await import("./chrono-delorean");
  const { ensureProfile } = await import("./profile-store");
  return { ...chrono, ensureProfile };
}

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.CHRONO_DELOREAN_MODE;
});

describe("CHRONO_DELOREAN_ENABLED gating", () => {
  it("is false with no CHRONO_DELOREAN_MODE set, even outside production", async () => {
    const { CHRONO_DELOREAN_ENABLED } = await loadChrono({ nodeEnv: "development" });
    expect(CHRONO_DELOREAN_ENABLED).toBe(false);
  });

  it("is false in production even with CHRONO_DELOREAN_MODE=1 -- the load-bearing case", async () => {
    const { CHRONO_DELOREAN_ENABLED } = await loadChrono({ nodeEnv: "production", mode: "1" });
    expect(CHRONO_DELOREAN_ENABLED).toBe(false);
  });

  it("is false for any value of CHRONO_DELOREAN_MODE other than exactly '1'", async () => {
    const { CHRONO_DELOREAN_ENABLED } = await loadChrono({ nodeEnv: "development", mode: "true" });
    expect(CHRONO_DELOREAN_ENABLED).toBe(false);
  });

  it("is true only with both a non-production NODE_ENV and CHRONO_DELOREAN_MODE=1", async () => {
    const { CHRONO_DELOREAN_ENABLED } = await loadChrono({ nodeEnv: "development", mode: "1" });
    expect(CHRONO_DELOREAN_ENABLED).toBe(true);
  });
});

describe("resolveChronoNow", () => {
  it("returns real time when disabled, without ever touching a profile", async () => {
    const chrono = await loadChrono({ nodeEnv: "development" });
    const before = Date.now();
    const now = await chrono.resolveChronoNow(randomUUID());
    const after = Date.now();
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(after);
  });

  it("adds the stored offset to real time once one is set", async () => {
    const chrono = await loadChrono({ nodeEnv: "development", mode: "1" });
    const token = randomUUID();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    await chrono.setChronoDeloreanOffset(token, threeDaysMs);

    const before = Date.now();
    const now = await chrono.resolveChronoNow(token);
    const after = Date.now();

    expect(now.getTime()).toBeGreaterThanOrEqual(before + threeDaysMs);
    expect(now.getTime()).toBeLessThanOrEqual(after + threeDaysMs);
  });

  it("never lets a disabled build see an offset set while enabled -- each is its own module instance", async () => {
    const enabled = await loadChrono({ nodeEnv: "development", mode: "1" });
    const token = randomUUID();
    await enabled.ensureProfile(token);
    await enabled.setChronoDeloreanOffset(token, 999_999);

    const disabled = await loadChrono({ nodeEnv: "development" });
    const before = Date.now();
    const now = await disabled.resolveChronoNow(token);
    expect(now.getTime() - before).toBeLessThan(1000);
  });
});

describe("mutating the offset requires the harness to be enabled", () => {
  it("setChronoDeloreanOffset throws ChronoDeloreanDisabledError when disabled", async () => {
    const chrono = await loadChrono({ nodeEnv: "development" });
    await expect(chrono.setChronoDeloreanOffset(randomUUID(), 1000)).rejects.toBeInstanceOf(
      chrono.ChronoDeloreanDisabledError,
    );
  });

  it("advanceChronoDeloreanOffset throws ChronoDeloreanDisabledError when disabled", async () => {
    const chrono = await loadChrono({ nodeEnv: "development" });
    await expect(chrono.advanceChronoDeloreanOffset(randomUUID(), 1000)).rejects.toBeInstanceOf(
      chrono.ChronoDeloreanDisabledError,
    );
  });
});

describe("offset arithmetic and bounds, once enabled", () => {
  it("advance is additive across repeated calls", async () => {
    const chrono = await loadChrono({ nodeEnv: "development", mode: "1" });
    const token = randomUUID();
    const oneDay = 24 * 60 * 60 * 1000;

    const first = (await chrono.advanceChronoDeloreanOffset(token, oneDay)) as { offsetMs: number };
    expect(first.offsetMs).toBe(oneDay);

    const second = (await chrono.advanceChronoDeloreanOffset(token, oneDay)) as { offsetMs: number };
    expect(second.offsetMs).toBe(oneDay * 2);

    const rewound = (await chrono.advanceChronoDeloreanOffset(token, -oneDay)) as {
      offsetMs: number;
    };
    expect(rewound.offsetMs).toBe(oneDay);
  });

  it("rejects a set beyond +365 days with ChronoDeloreanRangeError", async () => {
    const chrono = await loadChrono({ nodeEnv: "development", mode: "1" });
    const tooFar = 366 * 24 * 60 * 60 * 1000;
    await expect(chrono.setChronoDeloreanOffset(randomUUID(), tooFar)).rejects.toBeInstanceOf(
      chrono.ChronoDeloreanRangeError,
    );
  });

  it("rejects an advance that would push the total beyond -365 days", async () => {
    const chrono = await loadChrono({ nodeEnv: "development", mode: "1" });
    const token = randomUUID();
    const maxBack = -365 * 24 * 60 * 60 * 1000;
    await chrono.setChronoDeloreanOffset(token, maxBack);
    await expect(chrono.advanceChronoDeloreanOffset(token, -1)).rejects.toBeInstanceOf(
      chrono.ChronoDeloreanRangeError,
    );
  });
});

describe("readChronoDeloreanStatus", () => {
  it("answers enabled:false with matching real/simulated clocks when disabled, never throwing", async () => {
    const chrono = await loadChrono({ nodeEnv: "development" });
    const status = await chrono.readChronoDeloreanStatus(randomUUID());
    expect(status.enabled).toBe(false);
    expect(status.offsetMs).toBe(0);
    expect(status.realNowIso).toBe(status.simulatedNowIso);
  });
});
