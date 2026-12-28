import { shotFired } from "@/lib/stackdead/aim";
import { resolveCircleAgainstWalls, capLength } from "@/lib/stackdead/geometry";
import type { HostSession } from "@/lib/stackdead/net/host";
import { blendStates } from "@/lib/stackdead/net/interpolate";
import { muzzleAt } from "@/lib/stackdead/people";
import { currentWeapon, isDown, NO_INPUT, STEP_SECONDS } from "@/lib/stackdead/sim";
import type { PlayerInput, SimEvent, SimState } from "@/lib/stackdead/types";
import { react } from "./reactions";
import type { NetPlay, Point, SceneShared } from "./shared";

/** A guest's own player is drawn ahead of the host's word; it is eased back at this rate a second, and snapped when this far (pixels) apart. */
const PREDICTION_PULL = 3;
const PREDICTION_SNAP = 140;
/** A guessed shot the host never confirmed (a dry gun, a blocked trigger) is forgotten after this long. */
const GUESS_LIFE_MS = 700;

/**
 * A run shared between phones. The host's tab runs the sim; a guest draws the host's pictures, moving its own
 * player and showing its own shots at once so they do not wait for the round trip.
 */
export class PartyLink {
  private picture: { older: SimState | null; newer: SimState | null; at: number; gap: number };
  /** Pictures from the host that have not had their events played yet. */
  private incoming: SimState[] = [];
  private predicted: Point | null = null;
  /**
   * A guest shows its own shots at once and then skips the host's report of each: when each guess was made
   * (scene ms), and when the gun can next fire.
   */
  private guessedShots: number[] = [];
  private nextGuessAt = 0;

  constructor(private readonly scene: SceneShared, private readonly net: NetPlay, first: SimState) {
    this.picture = { older: null, newer: first, at: performance.now(), gap: 1000 / 15 };
  }

  join(): void {
    const net = this.net;
    this.keepAwake();
    if (net.role.kind === "host") {
      const host = net.role.host;
      const off = host.onStep(() => this.scene.stepDone(this.scene.sim.events, STEP_SECONDS));
      this.scene.whenGone(off);
      this.keepRunning(host);
      return;
    }
    const off = net.role.guest.onState((state) => {
      const now = performance.now();
      this.picture = { older: this.picture.newer, newer: state, at: now, gap: Math.max(30, Math.min(250, now - this.picture.at)) };
      this.incoming.push(state);
      if (this.incoming.length > 8) this.incoming.shift();
    });
    this.scene.whenGone(off);
    // Frames stop behind the rotate screen and in a hidden tab, and a host drops a guest it stops hearing.
    const beat = window.setInterval(() => net.role.kind === "guest" && net.role.guest.tick(), 500);
    this.scene.whenGone(() => window.clearInterval(beat));
  }

  play(frame: number): void {
    const net = this.net;
    if (net.role.kind === "host") {
      net.role.host.setLocalInput(this.scene.controls.takeInput());
      net.role.host.tickTo(performance.now());
      return;
    }
    const guest = net.role.guest;
    const input = this.scene.controls.takeInput();
    guest.setInput(input);
    guest.tick();
    const { older, newer, at, gap } = this.picture;
    // Pictures come in a few at a time: play what happened in each, in order, against the picture it came with.
    const waiting = this.incoming.splice(0);
    for (const state of waiting) {
      this.scene.sim = state;
      this.scene.stepDone(state.events, gap / 1000);
    }
    if (!newer) return;
    this.scene.sim = blendStates(older ?? newer, newer, (performance.now() - at) / gap);
    this.predictSelf(input, frame, newer);
    this.guessShot(input);
  }

  /** True if the host is only confirming a shot this guest has already shown. */
  confirmsGuess(): boolean {
    if (this.net.role.kind !== "guest" || this.guessedShots.length === 0) return false;
    this.guessedShots.shift();
    return true;
  }

  expireGuesses(): void {
    const now = this.scene.time.now;
    this.guessedShots = this.guessedShots.filter((at) => now - at < GUESS_LIFE_MS);
  }

  /**
   * A browser slows a hidden tab to a crawl, and the host's tab is where the game runs. A worker's timer is
   * not slowed. The frame loop and the timer both report the time; each covers only what the other has not.
   */
  private keepRunning(host: HostSession): void {
    let worker: Worker | null = null;
    let url: string | null = null;
    try {
      url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 33);"], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = () => host.tickTo(performance.now());
    } catch {
      // No workers (or the page forbids them): the run then only moves while this tab is showing.
    }
    const onHidden = () => {
      if (document.hidden) host.setLocalInput(NO_INPUT);
    };
    document.addEventListener("visibilitychange", onHidden);
    this.scene.whenGone(() => {
      document.removeEventListener("visibilitychange", onHidden);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
    });
  }

  private keepAwake(): void {
    type Lock = { release: () => Promise<void> };
    const wake = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<Lock> } }).wakeLock;
    if (!wake) return;
    let lock: Lock | null = null;
    let gone = false;
    const ask = () => {
      if (document.hidden) return;
      void wake.request("screen").then((got) => {
        // The game can close while the browser is still deciding.
        if (gone) void got.release().catch(() => {});
        else lock = got;
      }, () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    this.scene.whenGone(() => {
      document.removeEventListener("visibilitychange", ask);
      gone = true;
      void (lock as Lock | null)?.release().catch(() => {});
    });
  }

  private guessShot(input: PlayerInput): void {
    const me = this.scene.me;
    const now = this.scene.time.now;
    if (!input.fire || this.scene.sim.status !== "playing" || isDown(me) || me.reloadLeft > 0 || me.ammo[me.weaponIndex] <= 0 || now < this.nextGuessAt) return;
    const weapon = currentWeapon(me);
    this.nextGuessAt = now + 1000 / weapon.fireRate;
    this.guessedShots.push(now);
    shotFired(this.scene.controls.trigger);
    const event: SimEvent = { type: "shot", player: this.scene.localPlayer, pos: muzzleAt(me.pos, me.aim, weapon.id) };
    react(this.scene, event);
    this.scene.soundFeed.hearFrom(me, event);
  }

  private predictSelf(input: PlayerInput, frame: number, host: SimState): void {
    const me = this.scene.sim.players[this.scene.localPlayer];
    const said = host.players[this.scene.localPlayer];
    if (!me || !said || isDown(said) || this.scene.sim.status !== "playing") {
      this.predicted = null;
      return;
    }
    // After a portal, a respawn or a long stall the host's word wins outright.
    if (!this.predicted || Math.hypot(said.pos.x - this.predicted.x, said.pos.y - this.predicted.y) > PREDICTION_SNAP) this.predicted = { ...said.pos };
    const { x: mx, y: my } = capLength(input.move);
    this.predicted.x += mx * me.moveSpeed * frame;
    this.predicted.y += my * me.moveSpeed * frame;
    resolveCircleAgainstWalls(this.predicted, me.radius, this.scene.sim.walls);
    const pull = Math.min(1, PREDICTION_PULL * frame);
    this.predicted.x += (said.pos.x - this.predicted.x) * pull;
    this.predicted.y += (said.pos.y - this.predicted.y) * pull;
    me.pos = { ...this.predicted };
    me.aim = input.aim;
    me.moving = Math.hypot(mx, my) > 0.1;
  }
}
