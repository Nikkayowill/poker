import { shotFired } from "@/lib/stackdead/aim";
import { capLength } from "@/lib/stackdead/geometry";
import type { HostSession } from "@/lib/stackdead/net/host";
import { blendStates } from "@/lib/stackdead/net/interpolate";
import { predictPosition, ShotGuesser } from "@/lib/stackdead/net/predict";
import { muzzleAt } from "@/lib/stackdead/people";
import { currentWeapon, isDown, NO_INPUT, STEP_SECONDS } from "@/lib/stackdead/sim";
import type { PlayerInput, SimEvent, SimState } from "@/lib/stackdead/types";
import { react } from "./reactions";
import type { NetPlay, Point, SceneShared } from "./shared";

/**
 * A run shared between phones. The host's tab runs the sim; a guest draws the host's pictures, moving its own
 * player and showing its own shots at once so they do not wait for the round trip.
 */
export class PartyLink {
  private picture: { older: SimState | null; newer: SimState | null; at: number; gap: number };
  /** Pictures from the host that have not had their events played yet. */
  private incoming: SimState[] = [];
  private predicted: Point | null = null;
  private readonly shots = new ShotGuesser();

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
    return this.net.role.kind === "guest" && this.shots.confirm();
  }

  expireGuesses(): void {
    this.shots.expire(this.scene.time.now);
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
    if (this.scene.sim.status !== "playing" || !this.shots.guess(me, input.fire, this.scene.time.now)) return;
    shotFired(this.scene.controls.trigger);
    const event: SimEvent = { type: "shot", player: this.scene.localPlayer, pos: muzzleAt(me.pos, me.aim, currentWeapon(me).id) };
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
    this.predicted = predictPosition(this.predicted, said.pos, input.move, me.moveSpeed, me.radius, this.scene.sim.walls, frame);
    me.pos = { ...this.predicted };
    me.aim = input.aim;
    const { x, y } = capLength(input.move);
    me.moving = Math.hypot(x, y) > 0.1;
  }
}
