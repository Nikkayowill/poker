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

  it("plays at full level outdoors", async () => {
    const { track } = await playing();
    expect(track.volume).toBe(1);
  });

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

  it("drops under the speaker and comes back after, on top of the room's level", async () => {
    const { music, track } = await playing();
    music.setStackAcresMusicRoomGain(0.3, 0);
    music.duckStackAcresMusic(2000, 0.5, 500);
    await vi.advanceTimersByTimeAsync(400);
    expect(track.volume).toBeCloseTo(0.15, 5);
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(600);
    expect(track.volume).toBeCloseTo(0.3, 5);
  });

  it("lets the newest duck decide when the score comes back", async () => {
    const { music, track } = await playing();
    music.duckStackAcresMusic(1000, 0.5, 100);
    await vi.advanceTimersByTimeAsync(800);
    music.duckStackAcresMusic(1000, 0.5, 100);
    await vi.advanceTimersByTimeAsync(500);
    // The first duck's timer has passed, but the second is still holding.
    expect(track.volume).toBeCloseTo(0.5, 5);
    await vi.advanceTimersByTimeAsync(700);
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

  it("starts the next visit outdoors at full level", async () => {
    const { music } = await playing();
    music.setStackAcresMusicRoomGain(0.3, 0);
    music.stopStackAcresMusic();
    await music.playStackAcresMusic("day");
    await vi.advanceTimersByTimeAsync(2100);
    expect(FakeAudio.made.at(-1)!.volume).toBe(1);
  });
});
