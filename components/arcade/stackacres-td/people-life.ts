import type Phaser from "phaser4";
import type { EmoteKind } from "../stackacres/world-contract";

type Dir = "down" | "up" | "left" | "right";

const GREET_REACH = 40;
const GREET_COOLDOWN_MS = 90_000;
const FARMER_IDLE_AFTER_MS = 1600;
const EMOTE_DEPTH = 10_001;
const EMOTE_HOLD_MS = 1500;
const EMOTE_FADE = [0.66, 0.33];
const EMOTE_FADE_STEP_MS = 90;

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

interface Npc {
  sprite: Phaser.GameObjects.Sprite;
  facing: Dir;
  near: boolean;
  greetedAt: number;
  timeScale: number;
  driven: boolean;
}

/** `waiting` is someone with a part of their own story ready to tell: they have something to say, and show it. */
export function greeting(close: boolean, hour: number, waiting = false): EmoteKind {
  if (hour >= 22 || hour < 5) return "sleep";
  if (waiting) return "exclaim";
  if (close) return "heart";
  return "note";
}

export class PeopleLife {
  private npcs = new Map<string, Npc>();
  private emotes = new Map<string, { image: Phaser.GameObjects.Image; sprite: Phaser.GameObjects.Sprite; born: number }>();
  private stoodAt = 0;
  /** Set by the scene: whether this person counts the farmer as a friend. */
  closeTo: (name: string) => boolean = () => false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
    private readonly standing: Record<Dir, string>,
  ) {}

  clear(): void {
    this.npcs.clear();
    this.emotes.clear();
  }

  addNpc(name: string, sprite: Phaser.GameObjects.Sprite, driven = false): void {
    this.npcs.set(name, { sprite, facing: "down", near: false, greetedAt: Number.NEGATIVE_INFINITY, timeScale: 0.85 + Math.random() * 0.3, driven });
  }

  stood(time: number): void {
    this.stoodAt = time;
  }

  emote(who: string, kind: EmoteKind, time: number, farmer: Phaser.GameObjects.Sprite): void {
    const sprite = who === "farmer" ? farmer : this.npcs.get(who)?.sprite;
    if (!sprite?.visible) return;
    this.emotes.get(who)?.image.destroy();
    const image = this.keep(this.scene.add.image(0, 0, "common", `emote_${kind}`).setOrigin(0, 0).setDepth(EMOTE_DEPTH));
    this.emotes.set(who, { image, sprite, born: time });
    this.placeEmote(this.emotes.get(who)!, time, false);
  }

  update(
    time: number,
    farmer: { sprite: Phaser.GameObjects.Sprite; x: number; y: number; facing: Dir; walking: boolean },
    hour: number,
    reducedMotion: boolean,
  ): void {
    for (const [name, npc] of this.npcs) {
      if (!npc.sprite.visible || npc.driven) continue;
      const dx = farmer.x - npc.sprite.x;
      const dy = farmer.y - npc.sprite.y;
      const near = Math.hypot(dx, dy) < GREET_REACH;
      const facing: Dir = near ? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up") : "down";
      if (reducedMotion) {
        if (npc.sprite.anims.isPlaying) npc.sprite.anims.stop();
        if (npc.sprite.frame.name !== this.standing[facing]) npc.sprite.setFrame(this.standing[facing]);
      } else if (facing !== npc.facing || !npc.sprite.anims.isPlaying) {
        npc.sprite.play({ key: `idle_${facing}`, repeat: -1, timeScale: npc.timeScale, startFrame: Math.floor(Math.random() * 3) });
      }
      npc.facing = facing;
      if (near && !npc.near && time - npc.greetedAt > GREET_COOLDOWN_MS) {
        npc.greetedAt = time;
        this.emote(name, greeting(this.closeTo(name), hour), time, farmer.sprite);
      }
      npc.near = near;
    }

    const player = farmer.sprite;
    if (!reducedMotion && !farmer.walking && !player.anims.isPlaying && time - this.stoodAt > FARMER_IDLE_AFTER_MS) {
      player.play({ key: `idle_${farmer.facing}`, repeat: -1 });
    } else if (reducedMotion && player.anims.currentAnim?.key.startsWith("idle_")) {
      player.anims.stop();
      player.setFrame(this.standing[farmer.facing]);
    }

    for (const [who, emote] of this.emotes) {
      const age = time - emote.born;
      if (age >= EMOTE_HOLD_MS + EMOTE_FADE.length * EMOTE_FADE_STEP_MS || !emote.sprite.active) {
        emote.image.destroy();
        this.emotes.delete(who);
        continue;
      }
      this.placeEmote(emote, time, reducedMotion);
    }
  }

  private placeEmote(
    emote: { image: Phaser.GameObjects.Image; sprite: Phaser.GameObjects.Sprite; born: number },
    time: number,
    reducedMotion: boolean,
  ): void {
    const age = time - emote.born;
    const rise = reducedMotion ? 0 : age < 60 ? 2 : age < 120 ? 1 : 0;
    const bottom = Math.round(emote.sprite.y) - 32;
    emote.image.setPosition(Math.round(emote.sprite.x) - Math.floor(emote.image.width / 2), bottom - emote.image.height + rise);
    const fading = age - EMOTE_HOLD_MS;
    emote.image.setAlpha(fading < 0 ? 1 : EMOTE_FADE[Math.min(EMOTE_FADE.length - 1, Math.floor(fading / EMOTE_FADE_STEP_MS))]);
  }
}
