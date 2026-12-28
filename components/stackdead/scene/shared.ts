import * as Phaser from "phaser";
import type { GuestSession } from "@/lib/stackdead/net/client";
import type { HostSession } from "@/lib/stackdead/net/host";
import type { Progress, RunResult } from "@/lib/stackdead/progress";
import type { Interaction } from "@/lib/stackdead/sim";
import type { EnemyState, PickupKind, PlayerState, SimEvent, SimState } from "@/lib/stackdead/types";
import { BossFx } from "../boss-fx";
import { GunFx } from "../gun-fx";
import { PersonFx } from "../person-fx";
import { StackDeadAudio } from "../stackdead-audio";
import { Controls } from "./controls";
import { Effects } from "./effects";
import { Hud } from "./hud";
import { PeopleView } from "./people-view";
import { SoundFeed } from "./sound-feed";

/**
 * What the files in this folder have in common. Each of them draws or reads one thing and reaches the rest
 * of the scene through `SceneShared`; StackDeadScene is the only thing that implements it.
 *
 * Positions in the world are sim pixels. Positions on screen are canvas pixels, and `layoutNow.u` is how
 * many canvas pixels make one CSS pixel.
 */

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface NetPlay {
  room: string;
  role: { kind: "host"; host: HostSession } | { kind: "guest"; guest: GuestSession };
  localPlayer: number;
  names: string[];
}

export interface Point {
  x: number;
  y: number;
}

export type ButtonName = "reload" | "swap" | "use" | "melee" | "grenade";
export const BUTTON_NAMES: readonly ButtonName[] = ["reload", "swap", "use", "melee", "grenade"];

export interface Layout {
  u: number;
  width: number;
  height: number;
  insets: Insets;
  moveHome: Point;
  pauseHome: Point;
  buttons: Record<ButtonName, Point>;
}

export interface SceneShared extends Phaser.Scene {
  sim: SimState;
  readonly me: PlayerState;
  readonly localPlayer: number;
  readonly net: NetPlay | null;
  touch: boolean;
  readonly layoutNow: Layout;
  readonly zoom: number;
  readonly lowQuality: boolean;
  readonly manualPause: boolean;
  readonly showFps: boolean;
  /** What USE would do right now. */
  readonly nearby: Interaction | null;
  readonly sensed: { enemy: EnemyState; strength: number }[];

  /** The big line across the screen, the small one in the status bar, and an open note. */
  banner: { text: string; left: number; size?: number };
  hint: { text: string; left: number };
  reading: { title: string; text: string; left: number };
  progress: Progress;
  readonly result: RunResult | null;
  readonly runMedals: readonly string[];

  readonly worldLayer: Phaser.GameObjects.Layer;
  readonly audio: StackDeadAudio;
  readonly soundFeed: SoundFeed;
  readonly controls: Controls;
  readonly hud: Hud;
  readonly effects: Effects;
  readonly people: PeopleView;
  readonly gunFx: GunFx;
  readonly bossFx: BossFx;
  readonly personFx: PersonFx;

  worldToScreen(x: number, y: number): Point;
  screenToWorld(x: number, y: number): Point;
  nameOf(id: number): string;
  buzz(ms: number): void;
  prefetchTown(): void;
  restart(): void;
  togglePause(): void;
  /** True if the tap was for a menu, a card or an open note, not for the fight. */
  handleMenuTap(pointer: Phaser.Input.Pointer): boolean;
  stepDone(events: readonly SimEvent[], dt: number): void;
  /** Runs `undo` once, when the scene or the whole game goes away. */
  whenGone(undo: () => void): void;
}

export const COLORS = {
  wood: 0x8a5a2b,
  woodEdge: 0x2e1c0c,
  lock: 0xff3b3b,
  hud: "#f4f1e8",
};
export const ART = "/stackdead/art";
export const DEPTH = { ground: -1000, decals: -900, flat: -500, effects: 100000 };
export const PICKUP_COLORS: Record<PickupKind, number> = { instakill: 0xff4d4d, nuke: 0xff9f43, double: 0xffe066, maxammo: 0x7ee787, carpenter: 0x63b3ff };
export const TEAM_COLORS = ["#7dff3c", "#ffd34d", "#6ec8ff", "#ff8fd0"];
/** CSS pixels. */
export const STICK_RADIUS = 54;
export const PAUSE_RADIUS = 24;
export const PAUSE_ROW = 38;

export function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
