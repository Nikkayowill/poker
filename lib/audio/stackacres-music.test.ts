import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { farmTrack, type FarmTrack } from "./stackacres-music";

describe("Seasons", () => {
  it("uses the clock, summer, winter, weather and shops, with a file for every cue", () => {
    const cues: FarmTrack[] = [
      farmTrack(6, 0, "fair", null),
      farmTrack(10, 2, "fair", null),
      farmTrack(12, 1, "fair", null),
      farmTrack(18, 0, "fair", null),
      farmTrack(21, 0, "fair", null),
      farmTrack(12, 3, "fair", null),
      farmTrack(9, 1, "rain", null),
      farmTrack(22, 0, "storm", "Your House"),
      farmTrack(14, 3, "snow", "The Market"),
    ];
    expect(cues).toEqual(["early-morning", "sunny-day", "beach-day", "waiting", "late-night",
      "wintry-forest", "rainy-day-fx", "rainy-day", "cozy-store"]);
    expect(farmTrack(13, 1, "rain", "General Store")).toBe("cozy-store");
    expect(farmTrack(23, 0, "storm", null)).toBe("rainy-day-fx");
    expect(farmTrack(12, 0, "snow", null)).toBe("wintry-forest");
    for (const track of cues) expect(existsSync(`public/audio/stackacres/seasons/${track}.mp3`)).toBe(true);
  });
});

function node() {
  return {
    context: { currentTime: 10 },
    gain: { value: 0, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), loopStart: 0, loop: false,
  };
}

describe("the farm score", () => {
  const sources: ReturnType<typeof node>[] = [];
  const levels: ReturnType<typeof node>[] = [];
  const decode = vi.fn(async () => ({ duration: 64 }));
  const request = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  const resume = vi.fn(async () => {});
  const suspend = vi.fn(async () => {});
  class Context {
    state = "suspended";
    currentTime = 10;
    resume = resume;
    suspend = suspend;
    close = vi.fn(async () => {});
    decodeAudioData = decode;
    createGain() { const gain = node(); levels.push(gain); return gain; }
    createBufferSource() { const source = node(); sources.push(source); return source; }
  }

  let music: typeof import("./stackacres-music");
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    sources.length = levels.length = 0;
    vi.stubGlobal("window", { AudioContext: Context });
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("fetch", request);
    music = await import("./stackacres-music");
  });
  afterEach(() => {
    music.stopStackAcresMusic();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  async function play(track: FarmTrack) {
    music.playStackAcresMusic(track);
    await vi.advanceTimersByTimeAsync(0);
  }

  it("keeps the menu quiet after a saved mute and resumes the selected weather on unmute", async () => {
    music.setStackAcresMusicMuted(true);
    await play("waiting");
    await play("rainy-day-fx");
    expect(request).not.toHaveBeenCalled();
    music.setStackAcresMusicMuted(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledWith("/audio/stackacres/seasons/rainy-day-fx.mp3", expect.anything());
    expect(sources[0].loop).toBe(true);
    expect(sources[0].loopStart).toBe(0);
  });

  it("plays the winter intro once and schedules a two-second crossfade", async () => {
    await play("waiting");
    await play("wintry-forest");
    await play("wintry-forest");
    expect(sources).toHaveLength(2);
    expect(sources[0].stop).toHaveBeenCalledWith(12);
    expect(sources[1].loopStart).toBe(32);
    expect(sources[1].loop).toBe(true);
    expect(levels[2].gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 12);
    music.playStackAcresMusic(null);
    for (const source of sources) expect(source.stop).toHaveBeenCalledWith();
  });

  it("uses the same room and announcement mix across tracks and resets it on exit", async () => {
    await play("sunny-day");
    music.setStackAcresMusicRoomGain(0.3, 1000);
    const ramp = levels[0].gain.linearRampToValueAtTime;
    expect(ramp).toHaveBeenLastCalledWith(0.3, 11);
    music.duckStackAcresMusic(1000);
    await play("cozy-store");
    expect(ramp).toHaveBeenLastCalledWith(0.15, 10.25);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ramp).toHaveBeenLastCalledWith(0.3, 10.9);
    music.stopStackAcresMusic();
    await play("waiting");
    expect(levels[3].gain.value).toBe(1);
  });

  it("suspends in a hidden tab and can resume on a gesture without duplicating the track", async () => {
    await play("waiting");
    vi.stubGlobal("document", { hidden: true });
    music.syncStackAcresMusicVisibility();
    expect(suspend).toHaveBeenCalledOnce();
    vi.stubGlobal("document", { hidden: false });
    music.resumeStackAcresMusic();
    expect(resume).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledOnce();
  });

  it.each(["stop", "mute", "change"])("discards a late decode after %s", async (action) => {
    let finish!: (value: { duration: number }) => void;
    decode.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await play("waiting");
    if (action === "stop") music.stopStackAcresMusic();
    if (action === "mute") music.setStackAcresMusicMuted(true);
    if (action === "change") await play("sunny-day");
    finish({ duration: 34 });
    await vi.advanceTimersByTimeAsync(0);
    expect(sources).toHaveLength(action === "change" ? 1 : 0);
  });
});
