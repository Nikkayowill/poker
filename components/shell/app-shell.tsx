"use client";

/**
 * Rendered once from app/layout.tsx around every route and never unmounted, so profile, music and session state
 * survive navigation.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { usePathname } from "next/navigation";
import { Capacitor } from "@capacitor/core";

import "@/components/pwa/install-event";
import { useStoredPreference } from "@/components/use-stored-preference";
import { playSound, setSoundEnabled } from "@/lib/audio/sound-effects";
import { isStackAcresSiteHost } from "@/lib/stackacres/site";
import { setMenuMusicSuppressed, setMenuMusicEnabled, startMenuMusic, stopMenuMusic } from "@/lib/audio/menu-music";
import { MUSIC_STORAGE_KEY, SOUND_STORAGE_KEY } from "@/lib/audio/sound-preference";
import { adoptSiblingSession } from "@/lib/auth/site-session";
import { cameFromFarmSite } from "@/lib/stackacres-return";
import { parseEnabledFlag } from "@/lib/profile/stored-preference";
import type { PlayerProfile } from "@/lib/profile/types";
import { LoadingScreen } from "@/components/loading/loading-screen";
import { OrbTransitionLayer } from "@/components/loading/orb-transition-layer";
import { PersistentChrome } from "@/components/shell/persistent-chrome";
import { useAndroidBackButton } from "@/components/shell/use-android-back-button";
import {
  browserSessionStorage,
  clearSessionContinuity,
  entryOpenedSnapshot,
  serverEntryOpenedSnapshot,
  serverProfileSnapshot,
  sessionProfileSnapshot,
  subscribeSessionCache,
  writeCachedProfile,
} from "@/lib/profile/session-continuity";

type AppShellValue = {
  soundEnabled: boolean;
  toggleSound: () => void;
  musicEnabled: boolean;
  toggleMenuMusic: () => void;
  immersive: boolean;
  setImmersive: (active: boolean) => void;
  profile: PlayerProfile | null;
  setProfile: Dispatch<SetStateAction<PlayerProfile | null>>;
  profileLoading: boolean;
  /** Re-fetches the profile from the server. Exposed for the same explicit refresh poker-app.tsx already did. */
  loadProfile: () => Promise<void>;
  /** Set only by the initial mount-time load failing; cleared by the next attempt that doesn't. */
  profileError: string | null;
  entryComplete: boolean;
};

const AppShellContext = createContext<AppShellValue | null>(null);

const PROFILE_REFRESH_MIN_GAP_MS = 5_000;

async function readProfile(): Promise<PlayerProfile | null> {
  const response = await fetch("/api/profile", { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Could not load your profile.");
  return data.profile;
}

export function useAppShell(): AppShellValue {
  const value = useContext(AppShellContext);
  if (!value) throw new Error("useAppShell() was called outside <AppShell>.");
  return value;
}

export function AppShell({ children }: { children: ReactNode }) {
  useAndroidBackButton();

  const pathname = usePathname();
  const farmRoute = pathname === "/games/stackacres";
  const [immersive, setImmersive] = useState(false);

  const [soundEnabled, setSoundEnabledState] = useStoredPreference<boolean>({
    key: SOUND_STORAGE_KEY,
    fallback: true,
    parse: parseEnabledFlag,
    apply: (enabled, cause) => {
      setSoundEnabled(enabled);
      // Plays only as confirmation of an actual unmute, and only after the
      // line above has unmuted the channel it plays through. The farm has its own taps.
      if (enabled && cause === "change" && !farmRoute && !isStackAcresSiteHost(window.location.host)) playSound("ui");
    },
  });
  const [musicEnabled, setMusicEnabledState] = useStoredPreference<boolean>({
    key: MUSIC_STORAGE_KEY,
    fallback: true,
    parse: parseEnabledFlag,
    apply: setMenuMusicEnabled,
  });

  const toggleSound = useCallback(() => {
    setSoundEnabledState((current) => !current);
  }, [setSoundEnabledState]);

  const toggleMenuMusic = useCallback(() => {
    setMusicEnabledState((current) => !current);
  }, [setMusicEnabledState]);

  useEffect(() => {
    // The farm site rewrites / to the same game. Check the host even on the first hydration pass.
    const farm = farmRoute || isStackAcresSiteHost(window.location.host);
    setMenuMusicSuppressed(farm);
    if (farm) return;
    setMenuMusicEnabled(musicEnabled);

    const sync = () => {
      if (!musicEnabled) return;
      if (immersive || document.hidden) stopMenuMusic();
      else startMenuMusic();
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      stopMenuMusic();
    };
  }, [immersive, musicEnabled, farmRoute]);

  useEffect(() => {
    if (!("serviceWorker" in window.navigator)) return;
    // The native shell updates itself; a caching service worker would only double-cache against the WebView.
    if (Capacitor.isNativePlatform()) return;
    if (process.env.NODE_ENV === "production") {
      void window.navigator.serviceWorker.register("/sw.js").catch(() => {
      });
      return;
    }

    // A development service worker can serve stale shell responses while Fast
    // Refresh is rebuilding. Keep npm run dev as a plain network experience.
    void window.navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => void registration.unregister());
    });
  }, []);

  const [loadedProfile, setLoadedProfile] = useState<PlayerProfile | null>(null);
  // Counts every write to the profile. A fetch that started before some other
  // write (a buy-in, a claim) must not land on top of it with an older balance.
  const profileWritesRef = useRef(0);
  const setProfile = useCallback<Dispatch<SetStateAction<PlayerProfile | null>>>((next) => {
    profileWritesRef.current += 1;
    setLoadedProfile(next);
  }, []);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const cachedProfile = useSyncExternalStore(
    subscribeSessionCache,
    useCallback(() => sessionProfileSnapshot(browserSessionStorage()), []),
    serverProfileSnapshot,
  );
  const profile = loadedProfile ?? (profileLoading ? cachedProfile : null);

  const entryComplete = useSyncExternalStore(
    subscribeSessionCache,
    useCallback(() => entryOpenedSnapshot(browserSessionStorage()), []),
    serverEntryOpenedSnapshot,
  );

  useEffect(() => {
    if (loadedProfile) writeCachedProfile(browserSessionStorage(), loadedProfile);
  }, [loadedProfile]);

  const loadProfile = useCallback(async () => {
    const writesAtStart = profileWritesRef.current;
    let next = await readProfile();
    // Sent here from the farm's own address: bring that player along rather than start a new guest.
    if (!next && cameFromFarmSite(window.location.search) && await adoptSiblingSession() === "adopted") {
      next = await readProfile();
    }
    if (profileWritesRef.current !== writesAtStart) return;
    setProfile(next);
    // No profile means the session is gone, so this tab's cached copy must not be shown to whoever arrives next.
    if (!next) clearSessionContinuity(browserSessionStorage());
  }, [setProfile]);

  // Deferred a tick: setting state while hydration is committing would swap markup underneath it.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProfile()
        .then(() => setProfileError(null))
        .catch((caught) => {
          setProfileError(caught instanceof Error ? caught.message : "Could not load your profile.");
        })
        .finally(() => setProfileLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProfile]);

  const lastBackgroundLoadRef = useRef(0);
  const refreshProfileInBackground = useCallback(() => {
    if (profileLoading) return;
    const now = Date.now();
    if (now - lastBackgroundLoadRef.current < PROFILE_REFRESH_MIN_GAP_MS) return;
    lastBackgroundLoadRef.current = now;
    void loadProfile().catch(() => {
    });
  }, [loadProfile, profileLoading]);

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) refreshProfileInBackground();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [refreshProfileInBackground]);

  const previousPathnameRef = useRef(pathname);
  useEffect(() => {
    const previous = previousPathnameRef.current;
    previousPathnameRef.current = pathname;
    if (pathname !== "/" || previous === "/") return;
    const timer = window.setTimeout(refreshProfileInBackground, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, refreshProfileInBackground]);

  const value: AppShellValue = {
    soundEnabled,
    toggleSound,
    musicEnabled,
    toggleMenuMusic,
    immersive,
    setImmersive,
    profile,
    setProfile,
    profileLoading,
    loadProfile,
    profileError,
    entryComplete,
  };

  return (
    <AppShellContext.Provider value={value}>
      {children}
      <PersistentChrome />
      <LoadingScreen active={profileLoading && !profile} error={profileError} />
      <OrbTransitionLayer />
    </AppShellContext.Provider>
  );
}
