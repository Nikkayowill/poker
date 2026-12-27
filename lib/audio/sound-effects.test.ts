import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUND_FILES, soundGain } from "./manifest";

interface FakeAudio {
  src: string;
  volume: number;
  preload: string;
  currentTime: number;
  readyState: number;
  play: ReturnType<typeof vi.fn>;
}

let built: FakeAudio[] = [];

async function loadPlayer() {
  built = [];
  class MockAudio implements FakeAudio {
    src: string;
    volume = 1;
    preload = "";
    currentTime = -1;
    readyState = 2;
    play = vi.fn(() => Promise.resolve());
    constructor(src: string) {
      this.src = src;
      built.push(this);
    }
  }
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  vi.resetModules();
  const player = await import("./sound-effects");
  built = [];
  return player;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("playSound", () => {
  it("gives two effects that share a recording their own element", async () => {
    const { playSound } = await loadPlayer();
    playSound("deal");
    playSound("card");

    expect(SOUND_FILES.deal).toBe(SOUND_FILES.card);
    expect(built).toHaveLength(2);
    expect(built[0].volume).toBeCloseTo(soundGain("deal"), 10);
    expect(built[1].volume).toBeCloseTo(soundGain("card"), 10);
  });

  it("reuses one element per effect rather than building them mid-hand", async () => {
    const { playSound } = await loadPlayer();
    playSound("call");
    playSound("call");
    playSound("call");
    expect(built).toHaveLength(1);
    expect(built[0].play).toHaveBeenCalledTimes(3);
  });

  it("goes silent when sound is off, and comes back without rebuilding", async () => {
    const { playSound, setSoundEnabled } = await loadPlayer();
    playSound("deal");
    setSoundEnabled(false);
    playSound("deal");
    playSound("fold");
    expect(built).toHaveLength(1);
    expect(built[0].play).toHaveBeenCalledTimes(1);

    setSoundEnabled(true);
    playSound("deal");
    expect(built).toHaveLength(1);
    expect(built[0].play).toHaveBeenCalledTimes(2);
  });

  it("drops a pending repeat if sound is turned off before it fires", async () => {
    vi.useFakeTimers();
    const { playSound, setSoundEnabled } = await loadPlayer();
    playSound("check");
    setSoundEnabled(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(built[0].play).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("survives a rejected play() without throwing", async () => {
    const { playSound } = await loadPlayer();
    playSound("chips");
    built[0].play.mockReturnValueOnce(Promise.reject(new Error("blocked")));
    expect(() => playSound("chips")).not.toThrow();
    await Promise.resolve();
  });
});
