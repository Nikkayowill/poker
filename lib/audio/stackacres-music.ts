import type { Sky } from "@/lib/stackacres-td/sky";
import type { AmbienceTimeOfDay } from "@/lib/stackacres/ambience-plan";
import { respectSilentSwitch } from "./audio-session";

export type FarmTrack = "waiting" | "early-morning" | "sunny-day" | "beach-day" | "late-night"
  | "cozy-store" | "rainy-day" | "rainy-day-fx" | "wintry-forest";

export function timeOfDay(hour: number): AmbienceTimeOfDay {
  if (hour >= 6 && hour < 18) return "day";
  if (hour >= 18 && hour < 21) return "dusk";
  return "night";
}

const SHOPS = new Set(["The Market", "General Store", "The Restaurant", "The Bakery"]);

export function farmTrack(hour: number, season: number, sky: Sky, building: string | null): FarmTrack {
  if (building && SHOPS.has(building)) return "cozy-store";
  if (sky === "rain" || sky === "storm") return building ? "rainy-day" : "rainy-day-fx";
  const time = timeOfDay(hour);
  if (time === "night") return "late-night";
  if (season === 3 || sky === "snow") return "wintry-forest";
  if (time === "dusk") return "waiting";
  if (hour < 10) return "early-morning";
  return season === 1 || sky === "heat" ? "beach-day" : "sunny-day";
}

interface Voice {
  track: FarmTrack;
  source: AudioBufferSourceNode;
  level: GainNode;
}

let ctx: AudioContext | null = null;
let mix: GainNode | null = null;
let roomGain = 1;
let duckGain = 1;
let duckTimer: ReturnType<typeof setTimeout> | undefined;
let muted = false;
let wanted: FarmTrack | null = null;
let pending: AbortController | null = null;
let current: Voice | null = null;
const voices = new Set<Voice>();

function ramp(node: GainNode, target: number, seconds: number) {
  const now = node.context.currentTime;
  const value = node.gain.value;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(value, now);
  node.gain.linearRampToValueAtTime(target, now + seconds);
}

export function setStackAcresMusicRoomGain(gain: number, rampMs = 1200): void {
  roomGain = Math.min(1, Math.max(0, gain));
  if (mix) ramp(mix, roomGain * duckGain, rampMs / 1000);
}

export function duckStackAcresMusic(holdMs: number, depth = 0.5, backMs = 900): void {
  clearTimeout(duckTimer);
  duckGain = Math.min(1, Math.max(0, depth));
  if (mix) ramp(mix, roomGain * duckGain, 0.25);
  duckTimer = setTimeout(() => {
    duckGain = 1;
    if (mix) ramp(mix, roomGain, backMs / 1000);
  }, holdMs);
}

function silence() {
  pending?.abort();
  pending = null;
  for (const voice of voices) voice.source.stop();
  voices.clear();
  current = null;
}

async function load(track: FarmTrack, context: AudioContext, output: GainNode) {
  const request = new AbortController();
  pending = request;
  try {
    const response = await fetch(`/audio/stackacres/seasons/${track}.mp3`, { signal: request.signal });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    // decodeAudioData cannot be aborted. A different room or save may already own the score.
    if (request.signal.aborted) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // The pack's winter intro and loop have exactly the same sample count.
    if (track === "wintry-forest") source.loopStart = buffer.duration / 2;
    const level = context.createGain();
    level.gain.value = 0;
    source.connect(level);
    level.connect(output);
    const voice = { track, source, level };
    source.onended = () => {
      voices.delete(voice);
      level.disconnect();
    };
    source.start();
    const fade = current ? 2 : 0.5;
    if (current) {
      ramp(current.level, 0, fade);
      current.source.stop(context.currentTime + fade);
    }
    ramp(level, 1, fade);
    voices.add(voice);
    current = voice;
  } catch (error) {
    if (!request.signal.aborted) console.debug("StackAcres music unavailable", track, error);
  } finally {
    if (pending === request) pending = null;
  }
}

/** Reuse the title's unlocked context when a save opens, even after an async load. */
export function resumeStackAcresMusic(): void {
  if (muted || !wanted || document.hidden) return;
  if (!ctx) {
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    respectSilentSwitch();
    ctx = new Audio();
    mix = ctx.createGain();
    mix.gain.value = roomGain * duckGain;
    mix.connect(ctx.destination);
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  if (!pending && current?.track !== wanted && mix) void load(wanted, ctx, mix);
}

export function playStackAcresMusic(track: FarmTrack | null): void {
  if (wanted === track) return;
  wanted = track;
  pending?.abort();
  pending = null;
  if (track) resumeStackAcresMusic();
  else silence();
}

export function setStackAcresMusicMuted(value: boolean): void {
  muted = value;
  if (value) silence();
  else resumeStackAcresMusic();
}

export function syncStackAcresMusicVisibility(): void {
  if (document.hidden) void ctx?.suspend().catch(() => {});
  else resumeStackAcresMusic();
}

export function stopStackAcresMusic(): void {
  wanted = null;
  silence();
  clearTimeout(duckTimer);
  roomGain = duckGain = 1;
  void ctx?.close().catch(() => {});
  ctx = null;
  mix = null;
}
