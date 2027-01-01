import type * as Phaser from "phaser4";
import { describe, expect, expectTypeOf, it } from "vitest";
import { DialogAudioController, keystrokes, VILLAGER_PITCH, type DialogSoundOutput } from "./dialog-audio";

const evenly = (text: string, ms: number) => Array.from(text, (_, i) => (i + 1) * ms);

interface Press {
  key: number;
  at: number;
  rate: number;
  gain: number;
}

function speakers(state: AudioContextState = "running") {
  const presses: Press[] = [];
  const stops: number[] = [];
  const context = {
    state,
    currentTime: 0,
    createGain: () => ({ gain: { value: 1 }, connect: (to: unknown) => to, disconnect: () => {} }),
    createBufferSource: () => {
      let level: { gain: { value: number } } | null = null;
      const source = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        onended: null,
        connect: (to: { gain: { value: number } }) => (level = to),
        start: (at: number) => presses.push({ key: source.buffer as number, at, rate: source.playbackRate.value, gain: level!.gain.value }),
        stop: () => stops.push(1),
      };
      return source;
    },
  };
  const output = { context, destination: {}, locked: false };
  return { presses, stops, context, output, plug: output as unknown as DialogSoundOutput };
}
const KEYS = [0, 1, 2, 3, 4, 5] as unknown as AudioBuffer[];

/** Types a line out at 60 frames a second. */
function typeOut(controller: DialogAudioController, sound: ReturnType<typeof speakers>, text: string, ms: number, pitch?: number) {
  const line = controller.startLine(text, evenly(text, ms), pitch);
  for (let t = 0; t <= text.length * ms; t += 16) {
    if (sound.context.state === "running") sound.context.currentTime += 0.016;
    line.advance(t);
  }
}

describe("keystrokes", () => {
  it("sounds every letter of slow text and every other one of fast text", () => {
    expect(keystrokes("abcdef", evenly("abcdef", 100))).toEqual([100, 200, 300, 400, 500, 600]);
    expect(keystrokes("abcdef", evenly("abcdef", 40))).toEqual([40, 120, 200]);
  });

  it("is silent for spaces, punctuation and tags", () => {
    expect(keystrokes(" ... ?! -- ", evenly(" ... ?! -- ", 100))).toEqual([]);
    const tagged = "[color=#ff0]a[/color] <b>b</b>{pause:300} c";
    const at = [..."abc"].map((letter) => (tagged.search(new RegExp(`(?<=[\\] >])${letter}(?![a-z>=])`)) + 1) * 100);
    expect(keystrokes(tagged, evenly(tagged, 100))).toEqual(at);
  });
});

describe("DialogAudioController", () => {
  it("uses all six keys before repeating and never the same one twice running", async () => {
    const sound = speakers();
    const controller = new DialogAudioController();
    await controller.attach(sound.plug, KEYS);
    typeOut(controller, sound, "a".repeat(600), 100);
    const keys = sound.presses.map((press) => press.key);
    expect(keys).toHaveLength(600);
    for (let i = 0; i < keys.length; i += 6) expect(new Set(keys.slice(i, i + 6)).size).toBe(6);
    expect(keys.some((key, i) => key === keys[i + 1])).toBe(false);
    expect(sound.stops).toEqual([]);
  });

  it("varies every press by up to 45 cents and a tenth of its volume, around the villager's pitch", async () => {
    for (const pitch of Object.values(VILLAGER_PITCH)) {
      const sound = speakers();
      const controller = new DialogAudioController();
      await controller.attach(sound.plug, KEYS);
      typeOut(controller, sound, "a".repeat(400), 100, pitch);
      const cents = sound.presses.map((press) => 1200 * Math.log2(press.rate) - pitch);
      expect(Math.max(...cents)).toBeGreaterThan(30);
      expect(Math.min(...cents)).toBeLessThan(-30);
      expect(Math.max(...cents.map(Math.abs))).toBeLessThanOrEqual(45.001);
      const gains = sound.presses.map((press) => press.gain / 0.4);
      expect(Math.max(...gains)).toBeLessThanOrEqual(1.1);
      expect(Math.min(...gains)).toBeGreaterThanOrEqual(0.9);
      expect(new Set(sound.presses.map((press) => press.rate)).size).toBe(400);
    }
  });

  it("keeps an even rhythm however the frames land", async () => {
    const sound = speakers();
    const controller = new DialogAudioController();
    await controller.attach(sound.plug, KEYS);
    typeOut(controller, sound, "abcdefghijkl", 40);
    const times = sound.presses.map((press) => press.at);
    for (const [i, at] of times.slice(1).entries()) expect(at - times[i]).toBeCloseTo(0.08, 6);
  });

  it.each(["suspended", "locked"] as const)("drops what was typed while %s and picks up from there", async (how) => {
    const sound = speakers(how === "suspended" ? "suspended" : "running");
    if (how === "locked") sound.output.locked = true;
    const controller = new DialogAudioController();
    await controller.attach(sound.plug, KEYS);
    const text = "abcdefghij";
    const line = controller.startLine(text, evenly(text, 100));
    for (let t = 0; t <= 500; t += 16) line.advance(t);
    expect(sound.presses).toEqual([]);
    sound.context.state = "running";
    sound.output.locked = false;
    line.advance(520);
    expect(sound.presses.length).toBeLessThanOrEqual(1);
    for (let t = 536; t <= 1000; t += 16) {
      sound.context.currentTime += 0.016;
      line.advance(t);
    }
    // The fifth letter was only 20 ms old when the sound came on. The four before it are gone.
    expect(sound.presses).toHaveLength(6);
  });

  it("does not let out a burst after a long stall", async () => {
    const sound = speakers();
    const controller = new DialogAudioController();
    await controller.attach(sound.plug, KEYS);
    const text = "a".repeat(50);
    const line = controller.startLine(text, evenly(text, 100));
    line.advance(0);
    sound.context.currentTime = 4;
    line.advance(4000);
    expect(sound.presses.length).toBeLessThanOrEqual(2);
  });

  it("is silent when muted, and an older line stops when a new one starts", async () => {
    const sound = speakers();
    const controller = new DialogAudioController();
    await controller.attach(sound.plug, KEYS);
    controller.muted = true;
    typeOut(controller, sound, "abc", 100);
    controller.muted = false;
    const old = controller.startLine("abc", evenly("abc", 100));
    controller.startLine("xyz", evenly("xyz", 100));
    old.advance(100);
    expect(sound.presses).toEqual([]);
  });

  it("takes Phaser's own sound manager", () => {
    expectTypeOf<Phaser.Sound.WebAudioSoundManager>().toExtend<DialogSoundOutput>();
  });
});
