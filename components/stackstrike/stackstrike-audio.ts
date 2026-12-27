import * as Phaser from "phaser";
import { ALL_SOUNDS, CueLimiter, MUSIC_TRACKS, MusicDirector, type Cue, type MusicInput, type MusicMix } from "@/lib/stackstrike/audio";

const DIR = "/stackstrike/audio";
const MUSIC_VOLUME = 0.5;
const HEART_VOLUME = 0.55;
const AMBIENT_VOLUME = 0.4;
/** More than this at once chokes a phone. */
const MAX_VOICES = 24;

export class StackStrikeAudio {
  private readonly director = new MusicDirector();
  private calm: Phaser.Sound.BaseSound | null = null;
  private fight: Phaser.Sound.BaseSound | null = null;
  private ambient: Phaser.Sound.BaseSound | null = null;
  private readonly limiter = new CueLimiter();
  private heartSlow: Phaser.Sound.BaseSound | null = null;
  private heartFast: Phaser.Sound.BaseSound | null = null;
  private voices = 0;
  private musicRequested = false;

  constructor(private readonly scene: Phaser.Scene) {}

  static preload(scene: Phaser.Scene): void {
    for (const name of ALL_SOUNDS) scene.load.audio(`ss-${name}`, `${DIR}/${name}.wav`);
  }

  startMusic(): void {
    if (this.musicRequested) return;
    this.musicRequested = true;
    for (const name of MUSIC_TRACKS) this.scene.load.audio(`ss-${name}`, `${DIR}/${name}.mp3`);
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.calm = this.loop("music-calm");
      this.fight = this.loop("music-fight");
      this.ambient = this.loop("ambient-night");
      this.heartSlow = this.loop("heart-slow");
      this.heartFast = this.loop("heart-fast");
    });
    this.scene.load.start();
  }

  private loop(name: string): Phaser.Sound.BaseSound | null {
    if (!this.scene.cache.audio.exists(`ss-${name}`)) return null;
    const sound = this.scene.sound.add(`ss-${name}`, { loop: true, volume: 0 });
    sound.play();
    return sound;
  }

  /** A delayed cue waits on the scene's clock, so a pause holds it too. */
  play(cues: readonly Cue[]): void {
    for (const cue of cues) {
      const key = `ss-${cue.name}`;
      if (!this.scene.cache.audio.exists(key)) continue;
      if (this.voices >= MAX_VOICES) return;
      if (!this.limiter.allow(cue.name, this.scene.time.now / 1000)) continue;
      const config = { volume: cue.volume, rate: cue.rate, pan: cue.pan };
      const start = () => {
        this.voices += 1;
        const sound = this.scene.sound.add(key, config);
        sound.once(Phaser.Sound.Events.COMPLETE, () => {
          this.voices = Math.max(0, this.voices - 1);
          sound.destroy();
        });
        sound.play();
      };
      if (cue.delay > 0) this.scene.time.delayedCall(cue.delay * 1000, start);
      else start();
    }
  }

  update(dt: number, input: MusicInput): MusicMix {
    const mix = this.director.update(dt, input);
    this.set(this.calm, mix.calm * MUSIC_VOLUME);
    this.set(this.fight, mix.fight * MUSIC_VOLUME);
    this.set(this.ambient, mix.ambient * AMBIENT_VOLUME);
    this.set(this.heartSlow, mix.heartSlow * HEART_VOLUME);
    this.set(this.heartFast, mix.heartFast * HEART_VOLUME);
    return mix;
  }

  private set(sound: Phaser.Sound.BaseSound | null, volume: number): void {
    if (sound && "setVolume" in sound) (sound as Phaser.Sound.WebAudioSound).setVolume(volume);
  }

  reset(): void {
    this.director.reset();
  }

  setMuted(muted: boolean): void {
    this.scene.sound.mute = muted;
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.sound.pauseAll();
    else this.scene.sound.resumeAll();
  }
}
