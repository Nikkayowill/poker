import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAmbienceMuted, setAmbienceRain, setAmbienceRoom, startAmbience, stopAmbience } from "./stackacres-ambience";
import { playVoice } from "./synth-voices";

// Exercise the real scheduler and its lookahead without playing samples or synthesising sound.
vi.mock("./synth-voices", () => ({
  noiseSource: () => new FakeNode(),
  RandomWalk: class { start() {} stop() {} },
  playVoice: vi.fn<typeof playVoice>((_ctx, _bus, _voice, at) => at),
}));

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

describe("ambience scheduling", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    vi.stubGlobal("window", Object.assign(new EventTarget(), { AudioContext: FakeContext, setTimeout }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    setAmbienceMuted(false);
    setAmbienceRoom("house");
    setAmbienceRain(true);
    startAmbience();
  });

  afterEach(() => {
    stopAmbience();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("resumes quiet indoor rain without replaying missed drops", () => {
    setAmbienceMuted(true);
    vi.advanceTimersByTime(30_000);
    expect(playVoice).not.toHaveBeenCalled();
    setAmbienceMuted(false);
    vi.advanceTimersByTime(2_000);
    expect(playVoice).toHaveBeenCalledTimes(1);
    expect(vi.mocked(playVoice).mock.calls[0][2]).toBe("water-drop");
  });

  it("drops the old schedule when the farmer steps inside and when rain clears", () => {
    setAmbienceRoom("outdoors");
    vi.advanceTimersByTime(500);
    expect(playVoice).toHaveBeenCalled();
    setAmbienceRoom("house");
    vi.mocked(playVoice).mockClear();
    vi.advanceTimersByTime(2_000);
    expect(playVoice).toHaveBeenCalledTimes(1);
    setAmbienceRain(false);
    vi.advanceTimersByTime(5_000);
    expect(playVoice).toHaveBeenCalledTimes(1);
  });
});
