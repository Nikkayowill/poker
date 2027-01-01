import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playFarmSample, setAmbienceHerd, setAmbienceMuted, setAmbienceRain, setAmbienceRoom, startAmbience, stopAmbience } from "./stackacres-ambience";

class FakeNode {
  gain = { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
  frequency = { value: 0 };
  Q = { value: 0 };
  pan = { value: 0 };
  connect(to: FakeNode) { return to; }
  disconnect() {}
  stop() {}
}

class FakeContext {
  state = "running";
  get currentTime() { return Date.now() / 1000; }
  createGain() { return new FakeNode(); }
  createBiquadFilter() { return new FakeNode(); }
  createStereoPanner() { return new FakeNode(); }
  async resume() {}
  async close() {}
}

describe("sounds with several recordings", () => {
  const heard: unknown[] = [];
  class PlayingContext extends FakeContext {
    createBufferSource() {
      const source = Object.assign(new FakeNode(), { buffer: null as unknown, playbackRate: { value: 1 }, onended: null, start: () => heard.push(source.buffer) });
      return source;
    }
    async decodeAudioData(file: ArrayBuffer) { return file; }
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    vi.stubGlobal("window", Object.assign(new EventTarget(), { AudioContext: PlayingContext, setTimeout }));
    vi.stubGlobal("fetch", vi.fn(async (file: string) => ({ ok: true, arrayBuffer: async () => file })));
    heard.length = 0;
    setAmbienceMuted(false);
    setAmbienceRain(false);
    setAmbienceRoom("house");
    setAmbienceHerd({});
    startAmbience();
  });
  afterEach(() => {
    stopAmbience();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("never plays the same one twice running, and uses them all", async () => {
    playFarmSample("till");
    for (let i = 0; i < 60; i += 1) {
      await vi.advanceTimersByTimeAsync(100);
      playFarmSample("till");
    }
    expect(heard).toHaveLength(60);
    expect(heard.some((take, i) => take === heard[i + 1])).toBe(false);
    expect(new Set(heard).size).toBe(5);
  });

  it("has a file for every recording it asks for", async () => {
    setAmbienceRoom("outdoors");
    setAmbienceHerd({ hen: 2, pig: 2, cattle: 2 });
    await vi.advanceTimersByTimeAsync(3000);
    const asked = vi.mocked(fetch).mock.calls.map(([file]) => String(file));
    expect(asked.length).toBeGreaterThan(100);
    expect(asked.filter((file) => !existsSync(`public${file}`))).toEqual([]);
  });

  it("does not replay what it missed while muted", async () => {
    setAmbienceRoom("outdoors");
    setAmbienceMuted(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(heard).toEqual([]);
    setAmbienceMuted(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(heard.length).toBeLessThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(heard.length).toBeGreaterThan(5);
  });

  it("is silent in a room, and leaves the rain to the score", async () => {
    setAmbienceRoom("outdoors");
    setAmbienceRain(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(heard.length).toBeGreaterThan(0);
    expect(heard.filter((file) => /place-water|chick|duck|bee/.test(String(file)))).toEqual([]);
    setAmbienceRoom("grocery");
    heard.length = 0;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(heard).toEqual([]);
  });
});
