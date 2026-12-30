import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeAudio {
  static made: FakeAudio[] = [];
  src: string;
  loop = false;
  volume = 1;
  paused = true;
  currentTime = 0;
  constructor(src: string) {
    this.src = src;
    FakeAudio.made.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

async function load() {
  vi.resetModules();
  return import("./stackacres-music");
}

describe("the score in rooms", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudio.made = [];
    vi.stubGlobal("window", {});
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("localStorage", { getItem: () => null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function playing() {
    const music = await load();
    music.initStackAcresMusic();
    await music.playStackAcresMusic("day");
    await vi.advanceTimersByTimeAsync(2100);
    return { music, track: FakeAudio.made[0] };
  }

  it("eases down to the room's level on the way in and back up on the way out", async () => {
    const { music, track } = await playing();
    music.setStackAcresMusicRoomGain(0.3, 1000);
    await vi.advanceTimersByTimeAsync(500);
    expect(track.volume).toBeLessThan(1);
    expect(track.volume).toBeGreaterThan(0.3);
    await vi.advanceTimersByTimeAsync(600);
    expect(track.volume).toBeCloseTo(0.3, 5);
    music.setStackAcresMusicRoomGain(1, 1000);
    await vi.advanceTimersByTimeAsync(1100);
    expect(track.volume).toBeCloseTo(1, 5);
  });

  it("fades a new track in at the room's level, not past it", async () => {
    const { music } = await playing();
    music.setStackAcresMusicRoomGain(0.3, 0);
    await music.playStackAcresMusic("dusk");
    await vi.advanceTimersByTimeAsync(2100);
    const next = FakeAudio.made[1];
    expect(next.volume).toBeCloseTo(0.3, 5);
  });

  it("doesn't let a ramp still running when the music stops pull the next visit down", async () => {
    const { music } = await playing();
    music.setStackAcresMusicRoomGain(0.3, 1000);
    await vi.advanceTimersByTimeAsync(200);
    music.stopStackAcresMusic();
    await music.playStackAcresMusic("day");
    await vi.advanceTimersByTimeAsync(2100);
    expect(FakeAudio.made.at(-1)!.volume).toBe(1);
  });
});

describe("a track still loading", () => {
  let started: () => void;
  class SlowAudio extends FakeAudio {
    play() {
      return new Promise<void>((resolve) => {
        started = () => {
          this.paused = false;
          resolve();
        };
      });
    }
  }

  beforeEach(() => {
    FakeAudio.made = [];
    vi.stubGlobal("window", {});
    vi.stubGlobal("Audio", SlowAudio);
    vi.stubGlobal("localStorage", { getItem: () => null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(["stopStackAcresMusic", "setStackAcresMusicMuted"] as const)("stays silent after %s", async (call) => {
    const music = await load();
    const playing = music.playStackAcresMusic("day");
    if (call === "stopStackAcresMusic") music.stopStackAcresMusic();
    else music.setStackAcresMusicMuted(true);
    started();
    await playing;
    expect(FakeAudio.made[0].paused).toBe(true);
  });
});
