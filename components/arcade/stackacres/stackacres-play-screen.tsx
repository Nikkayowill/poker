"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { startAmbience } from "@/lib/audio/stackacres-ambience";
import { playStackAcresMusic } from "@/lib/audio/stackacres-music";
import { tapSound, toggleSound } from "@/lib/audio/ui-sounds";
import { useAppShell } from "@/components/shell/app-shell";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { useFloorBack } from "@/components/arcade/floor-back-link";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { ProfileModal } from "@/components/profile/profile-modal";
import type { PlayerProfile } from "@/lib/profile/types";
import { StackAcresLake } from "./stackacres-lake";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

interface StackAcresPlayScreenProps {
  onStart: () => void;
  /** Asked as Play is pressed: true when the opening follows, so the screen fades to black for it instead of to the farm. */
  willOpen: () => boolean;
  /** Loads in the background under this screen; null until it arrives. */
  profile: PlayerProfile | null;
  onProfileSaved: (profile: PlayerProfile) => void;
}

type MenuView = "root" | "settings" | "profile" | "credits";

/** How long the title screen takes to go to black for the opening. */
const PLAY_TO_BLACK_MS = 520;

export function StackAcresPlayScreen({ onStart, willOpen, profile, onProfileSaved }: StackAcresPlayScreenProps) {
  const [isActive, setIsActive] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [toBlack, setToBlack] = useState(false);
  const [menu, setMenu] = useState<MenuView>("root");
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { soundEnabled, toggleSound: toggleAppSound, musicEnabled, toggleMenuMusic } = useAppShell();
  const leave = useFloorBack();

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const handlePlay = async () => {
    if (isStarting) return;
    setIsStarting(true);
    tapSound();
    // The farm's AudioContext is built here, inside the tap, and not in the
    // farm's own effect 300ms later: iOS hands back a suspended context for
    // anything built outside a gesture, and the farm then played music with
    // no footsteps or tool sounds until the next touch. The farm's effect
    // still owns stopping it; its own start call is a no-op after this one.
    startAmbience();
    await playStackAcresMusic();
    // The opening starts on black, so this screen goes to black too: fading to clear would show the app
    // behind it for a moment before the cards.
    const opening = willOpen();
    setToBlack(opening);
    setIsActive(false);
    // Let the fade finish before the farm takes over.
    transitionTimerRef.current = setTimeout(() => {
      transitionTimerRef.current = null;
      onStart();
    }, opening ? PLAY_TO_BLACK_MS : 300);
  };

  const open = (view: MenuView) => {
    tapSound();
    setMenu(view);
  };

  return (
    <div className={clsx("sa-play-screen", { "is-fading": !isActive && !toBlack, "is-fading-dark": !isActive && toBlack })}>
      <StackAcresLake paused={menu !== "root"} />
      <div className="sa-play-content" inert={menu !== "root"}>
        <h1 className="sr-only">StackAcres</h1>
        <StackAcresLogo variant="wordmark" className="sa-play-logo" aria-hidden="true" alt="" />
        <nav className="sa-play-menu" aria-label="StackAcres">
          <button
            type="button"
            className="sa-play-go"
            aria-label={isStarting ? "Loading" : "Play"}
            disabled={isStarting}
            aria-busy={isStarting}
            onClick={() => void handlePlay()}
          >
            {isStarting ? "LOADING…" : "PLAY"}
          </button>
          <button
            type="button"
            className="sa-play-item"
            aria-label="Settings"
            title="Settings"
            onClick={() => open("settings")}
          >
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 14 14" fill="currentColor">
              <path fillRule="evenodd" d="M5 0h4v2h1V1h2v1h1v2h-1v1h2v4h-2v1h1v2h-1v1h-2v-1H9v2H5v-2H4v1H2v-1H1v-2h1V9H0V5h2V4H1V2h1V1h2v1h1zM5 4v1H4v4h1v1h4V9h1V5H9V4z" />
            </svg>
          </button>
          <button
            type="button"
            className="sa-play-item"
            onClick={() => {
              tapSound();
              leave();
            }}
          >
            <StackAcresPixelIcon name="back" />
            Back to StackChips
          </button>
        </nav>
      </div>

      {menu === "settings" && (
        <StackAcresSettingsPanel
          soundEnabled={soundEnabled}
          onToggleSound={toggleAppSound}
          musicEnabled={musicEnabled}
          onToggleMenuMusic={toggleMenuMusic}
          profileReady={profile !== null}
          onCredits={() => open("credits")}
          onEditProfile={() => open("profile")}
          onClose={() => setMenu("root")}
        />
      )}

      {menu === "profile" && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setMenu("settings")}
          onSaved={(saved) => {
            onProfileSaved(saved);
            setMenu("settings");
          }}
        />
      )}

      {menu === "credits" && <StackAcresCreditsPanel onClose={() => setMenu("settings")} />}
    </div>
  );
}

function StackAcresSettingsPanel({
  soundEnabled,
  onToggleSound,
  musicEnabled,
  onToggleMenuMusic,
  profileReady,
  onCredits,
  onEditProfile,
  onClose,
}: {
  soundEnabled: boolean;
  onToggleSound: () => void;
  musicEnabled: boolean;
  onToggleMenuMusic: () => void;
  profileReady: boolean;
  onCredits: () => void;
  onEditProfile: () => void;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal" role="dialog" aria-modal="true" aria-labelledby="sa-settings-title">
        <header className="profile-modal-header">
          <div>
            <h2 id="sa-settings-title">Settings</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="modal-close"
            onClick={() => {
              tapSound();
              onClose();
            }}
            aria-label="Close settings"
          >
            <StackAcresPixelIcon name="close" />
          </button>
        </header>
        <div className="htp-body">
          <button
            type="button"
            className="sa-settings-row"
            onClick={() => {
              toggleSound();
              onToggleSound();
            }}
          >
            <StackAcresPixelIcon name={soundEnabled ? "sound" : "mute"} />
            <span className="sa-settings-row-label">Sound</span>
            <span className="sa-settings-row-value">{soundEnabled ? "On" : "Off"}</span>
          </button>
          <button
            type="button"
            className="sa-settings-row"
            onClick={() => {
              toggleSound();
              onToggleMenuMusic();
            }}
          >
            <StackAcresPixelIcon name={musicEnabled ? "sound" : "mute"} />
            <span className="sa-settings-row-label">Menu music</span>
            <span className="sa-settings-row-value">{musicEnabled ? "On" : "Off"}</span>
          </button>
          <button type="button" className="sa-settings-row" disabled={!profileReady} onClick={onEditProfile}>
            <StackAcresPixelIcon name="journal" />
            <span className="sa-settings-row-label">Player profile</span>
            <span className="sa-settings-row-value">Edit</span>
          </button>
          <button type="button" className="sa-settings-row" onClick={onCredits}>
            <StackAcresPixelIcon name="journal" />
            <span className="sa-settings-row-label">Credits</span>
          </button>
        </div>
      </section>
    </div>
  );
}

function StackAcresCreditsPanel({ onClose }: { onClose: () => void }) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section
        className="profile-modal htp-modal sa-credits"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-credits-title"
      >
        <header className="profile-modal-header">
          <div>
            <h2 id="sa-credits-title">Credits</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="modal-close"
            onClick={() => {
              tapSound();
              onClose();
            }}
            aria-label="Close credits"
          >
            <StackAcresPixelIcon name="close" />
          </button>
        </header>
        <div className="htp-body">
          <h3>StackAcres</h3>
          <p>Made for StackChips. The logo, menus and icons are drawn for the farm in its own pixel art.</p>
          <h3>The people</h3>
          <p>
            Characters and their animations by LimeZu, from the Modern Interiors and Modern Farm character
            generators.
          </p>
          <h3>The land</h3>
          <p>
            The Homestead, the City, the Far Field, the Deep Woods and every room are LimeZu art: Modern Farm, Modern
            Exteriors and Modern Interiors. The forest past the edge of the map is [LPC] Trees by bluecarrot16 and
            others, under CC-BY-SA 3.0.
          </p>
          <h3>Lettering</h3>
          <p>Pixelify Sans by Stefie Justprince and Baloo 2 by Ek Type, both under the SIL Open Font License.</p>
          <p>
            <Link href="/credits" prefetch={false}>
              Every credit, layer by layer
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
