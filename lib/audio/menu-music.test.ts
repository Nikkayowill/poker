import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeAudio {
  src: string;
  loop: boolean;
  volume: number;
  preload: string;
  paused: boolean;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  addEventListener: (type: string, handler: EventListener) => void;
  handlers: Record<string, EventListener[]>;
}

let built: FakeAudio[] = [];
let listeners: Record<string, EventListener[]> = {};

function stubEnvironment() {
  built = [];
  listeners = {};
  class MockAudio implements FakeAudio {
    src: string;
    loop = false;
    volume = 0;
    preload = "";
    paused = true;
    handlers: Record<string, EventListener[]> = {};
    play = vi.fn(() => {
      this.paused = false;
      return Promise.resolve();
    });
    pause = vi.fn(() => {
      this.paused = true;
    });
    addEventListener = (type: string, handler: EventListener) => {
      (this.handlers[type] ??= []).push(handler);
    };
    constructor(src: string) {
      this.src = src;
      built.push(this);
    }
  }
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal("window", {
    addEventListener: (type: string, handler: EventListener) => {
      (listeners[type] ??= []).push(handler);
    },
    removeEventListener: vi.fn(),
    setInterval: (...args: Parameters<typeof setInterval>) => setInterval(...args),
    clearInterval: (...args: Parameters<typeof clearInterval>) => clearInterval(...args),
  });
}

function fireGesture() {
  for (const handler of listeners.pointerdown ?? []) handler(new Event("pointerdown"));
}

function fireEnded() {
  const audio = built[0];
  audio.paused = true;
  for (const handler of audio.handlers.ended ?? []) handler(new Event("ended"));
}

const PLAYLIST = [
  "/sounds/one.mp3",
  "/sounds/two.mp3",
  "/sounds/three.mp3",
  "/sounds/four.mp3",
];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  stubEnvironment();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("with a playlist", () => {
  async function loadPlayer() {
    vi.doMock("./music-manifest", () => ({
      MENU_MUSIC_TRACKS: PLAYLIST,
      MENU_MUSIC_GAIN: 0.4,
    }));
    return import("./menu-music");
  }

  it("does not loop the element, so `ended` can fire", async () => {
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    expect(built).toHaveLength(1);
    expect(built[0].loop).toBe(false);
    expect(PLAYLIST).toContain(built[0].src);
  });

  it("plays every track once before repeating any of them", async () => {
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    const played = [built[0].src];
    for (let i = 1; i < PLAYLIST.length; i += 1) {
      fireEnded();
      await vi.advanceTimersByTimeAsync(0);
      played.push(built[0].src);
    }
    expect([...played].sort()).toEqual([...PLAYLIST].sort());
  });

  it("does not play the same track twice across a cycle boundary", async () => {
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    for (let i = 1; i < PLAYLIST.length; i += 1) {
      fireEnded();
      await vi.advanceTimersByTimeAsync(0);
    }
    const last = built[0].src;
    fireEnded();
    await vi.advanceTimersByTimeAsync(0);
    expect(built[0].src).not.toBe(last);
  });

  it("hands off to StackAcres even during a pending play and resumes only after leaving", async () => {
    const menu = await loadPlayer();
    menu.startMenuMusic();
    menu.setMenuMusicSuppressed(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(built[0].paused).toBe(true);
    expect(built[0].volume).toBe(0);
    fireEnded();
    fireGesture();
    menu.startMenuMusic();
    expect(built[0].play).toHaveBeenCalledTimes(1);
    menu.setMenuMusicSuppressed(false);
    menu.startMenuMusic();
    expect(built[0].play).toHaveBeenCalledTimes(2);
  });

  it("stops advancing once it has been disabled", async () => {
    const { startMenuMusic, setMenuMusicEnabled } = await loadPlayer();
    startMenuMusic();
    await vi.advanceTimersByTimeAsync(1000);
    setMenuMusicEnabled(false);
    await vi.advanceTimersByTimeAsync(1000);

    const callsBefore = built[0].play.mock.calls.length;
    fireEnded();
    await vi.advanceTimersByTimeAsync(0);
    expect(built[0].play).toHaveBeenCalledTimes(callsBefore);
  });

  it("is idempotent: a second start while already playing builds nothing new", async () => {
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    await vi.advanceTimersByTimeAsync(1000);
    startMenuMusic();
    expect(built).toHaveLength(1);
    expect(built[0].play).toHaveBeenCalledTimes(1);
  });

  it("stops immediately when disabled, and does not resume on its own when re-enabled", async () => {
    const { startMenuMusic, setMenuMusicEnabled } = await loadPlayer();
    startMenuMusic();
    await vi.advanceTimersByTimeAsync(1000);
    setMenuMusicEnabled(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(built[0].pause).toHaveBeenCalledTimes(1);

    setMenuMusicEnabled(true);
    expect(built[0].play).toHaveBeenCalledTimes(1);
  });

  it("retries on the next real gesture after autoplay blocks the first attempt", async () => {
    const { startMenuMusic } = await loadPlayer();
    built = [];
    class BlockedThenAllowedAudio implements FakeAudio {
      src: string;
      loop = false;
      volume = 0;
      preload = "";
      paused = true;
      handlers: Record<string, EventListener[]> = {};
      pause = vi.fn(() => {
        this.paused = true;
      });
      addEventListener = (type: string, handler: EventListener) => {
        (this.handlers[type] ??= []).push(handler);
      };
      play = vi.fn(() => {
        if (this.play.mock.calls.length === 1) return Promise.reject(new Error("blocked"));
        this.paused = false;
        return Promise.resolve();
      });
      constructor(src: string) {
        this.src = src;
        built.push(this);
      }
    }
    vi.stubGlobal("Audio", BlockedThenAllowedAudio);

    startMenuMusic();
    await vi.advanceTimersByTimeAsync(0);
    expect(built[0].play).toHaveBeenCalledTimes(1);
    expect(built[0].paused).toBe(true);

    fireGesture();
    expect(built[0].play).toHaveBeenCalledTimes(2);
  });
});

describe("the OS media controls", () => {
  interface FakeSession {
    metadata: unknown;
    playbackState: string;
    setActionHandler: ReturnType<typeof vi.fn>;
    handlers: Record<string, (() => void) | null>;
  }

  function stubMediaSession(): FakeSession {
    const session: FakeSession = {
      metadata: null,
      playbackState: "none",
      handlers: {},
      setActionHandler: vi.fn((action: string, handler: (() => void) | null) => {
        session.handlers[action] = handler;
      }),
    };
    vi.stubGlobal("navigator", { mediaSession: session });
    vi.stubGlobal(
      "MediaMetadata",
      class {
        constructor(init: Record<string, unknown>) {
          Object.assign(this, init);
        }
      },
    );
    return session;
  }

  async function loadPlayer() {
    vi.doMock("./music-manifest", () => ({
      MENU_MUSIC_TRACKS: PLAYLIST,
      MENU_MUSIC_GAIN: 0.4,
      MENU_MUSIC_METADATA: {
        title: "StackChips",
        artist: "High Roller Arcade",
        album: "StackChips",
        artwork: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    }));
    return import("./menu-music");
  }

  // The whole point of this block: with no metadata published, a phone labels
  // the stream "Untitled" in its notification shade, which shipped to players.
  it("names the stream, so the phone has something to print", async () => {
    const session = stubMediaSession();
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    await vi.advanceTimersByTimeAsync(1000);

    expect(session.metadata).toMatchObject({
      title: "StackChips",
      artist: "High Roller Arcade",
    });
    expect(session.playbackState).toBe("playing");
  });

  it("plays normally where MediaSession does not exist", async () => {
    vi.stubGlobal("navigator", {});
    const { startMenuMusic } = await loadPlayer();
    startMenuMusic();
    await vi.advanceTimersByTimeAsync(1000);
    expect(built[0].play).toHaveBeenCalledTimes(1);
    expect(built[0].volume).toBeCloseTo(0.4, 5);
  });
});
