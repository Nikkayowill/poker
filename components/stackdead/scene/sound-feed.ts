import { Groaner, PLAYER_STRIDE, playerStep, readStrain, StepCounter, StreamGate, cuesFor, drawCues, type Cue, type CueContext } from "@/lib/stackdead/audio";
import { lineOfSight } from "@/lib/stackdead/geometry";
import { currentWeapon, isSleepingGuardian } from "@/lib/stackdead/sim";
import type { PlayerState, SimEvent } from "@/lib/stackdead/types";
import type { Point, SceneShared } from "./shared";

/** Decides what should be heard, from the sim's events and from what the player is doing. */
export class SoundFeed {
  /** The last cues played, newest last. For tests. */
  readonly heard: string[] = [];
  private playerSteps = new StepCounter(PLAYER_STRIDE);
  private groaner = new Groaner();
  private streamGate = new StreamGate();
  private lastPlayerPos: Point | null = null;
  private lastWeapon = 0;

  constructor(private readonly scene: SceneShared) {
    this.lastWeapon = scene.me.weaponIndex;
  }

  reset(): void {
    this.scene.audio.reset();
    this.groaner.reset();
    this.playerSteps.reset();
    this.lastWeapon = this.scene.me.weaponIndex;
  }

  /** The player has been moved, not walked: no footstep for the jump. */
  forgetPosition(): void {
    this.lastPlayerPos = null;
  }

  hearFrom(owner: PlayerState, event: SimEvent): void {
    this.hear(this.cueContext(owner), event);
  }

  private cueContext(owner: PlayerState = this.scene.me): CueContext {
    const listener = this.scene.me;
    const held = currentWeapon(owner);
    return {
      weaponId: held.id,
      shot: held.tier > 0 || held.special ? { rate: held.look.shotRate, volume: held.look.shotVolume } : undefined,
      ammo: { left: owner.ammo[owner.weaponIndex], size: held.magazineSize },
      listener: listener.pos,
      blocked: (point) => !lineOfSight(listener.pos, point, this.scene.sim.walls),
      roll: Math.random,
    };
  }

  private hear(ctx: CueContext, event: SimEvent): void {
    if (event.type === "shot" && !this.streamGate.allows(ctx.weaponId, this.scene.time.now / 1000)) return;
    this.playCues(cuesFor(event, ctx));
  }

  playCues(cues: Cue[]): void {
    if (cues.length === 0) return;
    this.scene.audio.play(cues);
    for (const cue of cues) this.heard.push(cue.name);
    if (this.heard.length > 80) this.heard.splice(0, this.heard.length - 80);
  }

  update(frame: number): void {
    const { enemies, status } = this.scene.sim;
    const player = this.scene.me;
    const playing = status === "playing";
    const ctx = this.cueContext();

    const moved = this.lastPlayerPos ? Math.hypot(player.pos.x - this.lastPlayerPos.x, player.pos.y - this.lastPlayerPos.y) : 0;
    this.lastPlayerPos = { ...player.pos };
    if (playing && player.moving && this.playerSteps.advance(moved) > 0) this.playCues([playerStep(ctx.roll)]);

    if (playing) this.playCues(this.groaner.update(frame, enemies.filter((enemy) => !isSleepingGuardian(enemy)), ctx));

    if (player.weaponIndex !== this.lastWeapon) {
      this.lastWeapon = player.weaponIndex;
      if (playing) this.playCues(drawCues(currentWeapon(this.scene.me).id));
    }

    this.scene.audio.update(frame, {
      hunted: enemies.some((enemy) => enemy.act?.mode !== "dormant"),
      strain: readStrain(player.health, player.maxHealth),
      ending: playing ? "none" : "dead",
    });
  }
}
