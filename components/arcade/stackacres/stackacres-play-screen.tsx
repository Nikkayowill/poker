"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { startAmbience, stopAmbience } from "@/lib/audio/stackacres-ambience";
import { playStackAcresMusic, stopStackAcresMusic } from "@/lib/audio/stackacres-music";
import { tapSound, toggleSound } from "@/lib/audio/ui-sounds";
import { useAppShell } from "@/components/shell/app-shell";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { useFloorBack } from "@/components/arcade/floor-back-link";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { ProfileModal } from "@/components/profile/profile-modal";
import type { PlayerProfile } from "@/lib/profile/types";
import { HomeScreenButton } from "@/components/pwa/stackacres-home-screen";
import { StackAcresKeyboardSettings } from "../stackacres-td/keyboard-settings";
import { StackAcresLake } from "./stackacres-lake";
import { dropCachedStackAcresView } from "@/lib/stackacres/save-visit";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

interface StackAcresPlayScreenProps {
  /** Why the player was sent back here. Opens on the save list with it showing. */
  notice: string | null;
  onStart: (newSlot: boolean) => void;
  /** Loads the save just picked, and settles once it is on hand (or failed). Nothing of a farm is read before this. */
  onSaveChosen: (save: string) => Promise<void>;
  /** Asked once the save has loaded: true when the opening follows, so the screen fades to black for it instead of to the farm. */
  willOpen: (newSlot: boolean) => boolean;
  /** The player's own profile, for the settings page. Null until it arrives. */
  profile: PlayerProfile | null;
  onProfileSaved: (profile: PlayerProfile) => void;
}

type MenuView = "root" | "settings" | "profile" | "credits" | "saves";
type FarmSaveSlot = { generation: string; slot: number; exists: boolean; name: string | null; lastPlayedAt: string | null; farmRevision: number };

/** How long the title screen takes to go to black for the opening. */
const PLAY_TO_BLACK_MS = 520;

export function StackAcresPlayScreen({ notice, onStart, onSaveChosen, willOpen, profile, onProfileSaved }: StackAcresPlayScreenProps) {
  const [isActive, setIsActive] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [toBlack, setToBlack] = useState(false);
  const [menu, setMenu] = useState<MenuView>(notice ? "saves" : "root");
  const [saveSlots, setSaveSlots] = useState<FarmSaveSlot[]>([]);
  const [saveSlotsLoading, setSaveSlotsLoading] = useState(notice !== null);
  const [saveSlotsError, setSaveSlotsError] = useState<string | null>(notice);
  const [selectingSlot, setSelectingSlot] = useState<number | null>(null);
  const [deletingSlot, setDeletingSlot] = useState<number | null>(null);
  const [savesNonce, setSavesNonce] = useState(0);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { soundEnabled, toggleSound: toggleAppSound, musicEnabled, toggleMenuMusic } = useAppShell();
  const leave = useFloorBack();

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  /** Fades the title away once the save is loaded. The sound was already started by the tap that picked it. */
  const startFarm = async (music: Promise<void>, newSlot: boolean) => {
    if (isStarting) return;
    setIsStarting(true);
    await music;
    // The opening starts on black, so this screen goes to black too: fading to clear would show the app
    // behind it for a moment before the movie.
    const opening = willOpen(newSlot);
    if (opening) stopStackAcresMusic();
    setToBlack(opening);
    setIsActive(false);
    // Let the fade finish before the farm takes over.
    transitionTimerRef.current = setTimeout(() => {
      transitionTimerRef.current = null;
      onStart(newSlot);
    }, opening ? PLAY_TO_BLACK_MS : 300);
  };

  const handlePlay = () => {
    if (isStarting) return;
    tapSound();
    setSaveSlotsLoading(true);
    setSaveSlotsError(null);
    setMenu("saves");
  };

  useEffect(() => {
    if (menu !== "saves") return;
    let active = true;
    // A first visit has no player yet. Make the guest one before asking for its saves.
    void fetch("/api/profile", { method: "POST", cache: "no-store" })
      .then((created) => {
        if (!created.ok) throw new Error("Could not set up your farm. Check your connection and try again.");
        return fetch("/api/stackacres/save-slots", { cache: "no-store" });
      })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as { slots?: FarmSaveSlot[]; error?: string } | null;
        if (!response.ok || !data?.slots) throw new Error(data?.error ?? "Could not load farm saves.");
        if (active) setSaveSlots(data.slots);
      })
      .catch((error: unknown) => {
        if (active) setSaveSlotsError(error instanceof Error ? error.message : "Could not load farm saves.");
      })
      .finally(() => {
        if (active) setSaveSlotsLoading(false);
      });
    return () => { active = false; };
  }, [menu, savesNonce]);

  const chooseSave = async (slot: number, name?: string) => {
    if (selectingSlot !== null || deletingSlot !== null || isStarting) return;
    const save = saveSlots.find((candidate) => candidate.slot === slot);
    if (!save) return;
    setSelectingSlot(slot);
    setSaveSlotsError(null);
    tapSound();
    // The farm's AudioContext and music are started here, inside the tap, before
    // anything is awaited: iOS hands back a suspended context for anything built
    // after the gesture, and the farm then played music with no footsteps or tool
    // sounds until the next touch. The farm's effect still owns stopping it; its
    // own start call is a no-op after this one.
    startAmbience();
    const music = playStackAcresMusic();
    try {
      const response = await fetch("/api/stackacres/save-slots/select", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot, name, generation: save.generation }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.status === 409) setSavesNonce((n) => n + 1);
      if (!response.ok) throw new Error(data?.error ?? "Could not open that farm save.");
      // The farm is read only now, for the save just picked, while the card still says it is opening.
      await onSaveChosen(`${slot}:${save.generation}`);
      await startFarm(music, !save.exists);
    } catch (error) {
      // Still on the title screen, so the farm's sound started by the tap stops again.
      stopAmbience();
      stopStackAcresMusic();
      setSaveSlotsError(error instanceof Error ? error.message : "Could not open that farm save.");
    } finally {
      setSelectingSlot(null);
    }
  };

  const deleteSave = async (slot: number) => {
    if (deletingSlot !== null || selectingSlot !== null) return;
    const save = saveSlots.find((candidate) => candidate.slot === slot);
    if (!save) return;
    setDeletingSlot(slot);
    setSaveSlotsError(null);
    try {
      const response = await fetch("/api/stackacres/save-slots/delete", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot, generation: save.generation, expectedRevision: save.farmRevision }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
      if (!response.ok) {
        // The farm moved on another screen. Reload the list so the next delete quotes the new revision.
        if (data?.code === "REVISION_CONFLICT") {
          setSaveSlotsLoading(true);
          setSavesNonce((n) => n + 1);
        }
        throw new Error(data?.error ?? "Could not delete that farm.");
      }
      dropCachedStackAcresView(`${slot}:${save.generation}`);
      setSaveSlotsLoading(true);
      setSavesNonce((n) => n + 1);
    } catch (error) {
      setSaveSlotsError(error instanceof Error ? error.message : "Could not delete that farm.");
    } finally {
      setDeletingSlot(null);
    }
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
          <HomeScreenButton className="sa-a2hs-entry" />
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

      {menu === "saves" && (
        <StackAcresSaveSlotsPanel
          slots={saveSlots}
          loading={saveSlotsLoading}
          error={saveSlotsError}
          selectingSlot={selectingSlot}
          deletingSlot={deletingSlot}
          onSelect={(slot, name) => void chooseSave(slot, name)}
          onDelete={(slot) => deleteSave(slot)}
          onClose={() => setMenu("root")}
        />
      )}
    </div>
  );
}

function StackAcresSaveSlotsPanel({
  slots,
  loading,
  error,
  selectingSlot,
  deletingSlot,
  onSelect,
  onDelete,
  onClose,
}: {
  slots: FarmSaveSlot[];
  loading: boolean;
  error: string | null;
  selectingSlot: number | null;
  deletingSlot: number | null;
  onSelect: (slot: number, name?: string) => void;
  onDelete: (slot: number) => Promise<void>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [naming, setNaming] = useState<number | null>(null);
  const [farmName, setFarmName] = useState("");
  const busyAny = selectingSlot !== null || deletingSlot !== null;

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal sa-save-slots" role="dialog" aria-modal="true" aria-labelledby="sa-save-slots-title">
        <header className="profile-modal-header">
          <div>
            <h2 id="sa-save-slots-title">Choose a farm</h2>
            <p>Each save has its own farm and progress.</p>
          </div>
          <button
            ref={closeButtonRef}
            className="modal-close"
            onClick={() => {
              tapSound();
              onClose();
            }}
            aria-label="Back to title screen"
          >
            <StackAcresPixelIcon name="back" />
          </button>
        </header>
        <div className="htp-body sa-save-slots-body" aria-busy={loading || busyAny}>
          {loading && <p className="sa-save-status" role="status">Loading farm saves…</p>}
          {!loading && slots.map((slot) => {
            const busy = selectingSlot === slot.slot;
            const lastPlayed = slot.lastPlayedAt ? new Date(slot.lastPlayedAt).toLocaleDateString() : null;
            if (naming === slot.slot) {
              const name = farmName.trim();
              return (
                <form
                  key={slot.slot}
                  className="sa-save-confirm"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (name && !busyAny) onSelect(slot.slot, name);
                  }}
                >
                  <label htmlFor="sa-farm-name"><strong>Name your farm</strong></label>
                  <input
                    id="sa-farm-name"
                    className="sa-save-name"
                    value={farmName}
                    maxLength={24}
                    autoFocus
                    autoComplete="off"
                    placeholder="Maple Hollow"
                    onChange={(event) => setFarmName(event.target.value)}
                  />
                  <div className="sa-save-confirm-actions">
                    <button type="submit" className="sa-save-keep" disabled={busyAny || !name}>
                      {busy ? "Starting…" : "Start farm"}
                    </button>
                    <button type="button" className="sa-save-keep" disabled={busyAny} onClick={() => { tapSound(); setNaming(null); }}>
                      Back
                    </button>
                  </div>
                </form>
              );
            }
            if (confirming === slot.slot) {
              const deleting = deletingSlot === slot.slot;
              return (
                <div key={slot.slot} className="sa-save-confirm" role="group" aria-label={`Delete farm ${slot.slot}`}>
                  <strong>Delete Farm {slot.slot}?</strong>
                  <span>Its land, animals, items and progress are erased for good. Your chips and account stay.</span>
                  <div className="sa-save-confirm-actions">
                    <button type="button" className="sa-save-delete" disabled={busyAny} onClick={() => void onDelete(slot.slot).then(() => setConfirming(null))}>
                      {deleting ? "Deleting…" : "Delete farm"}
                    </button>
                    <button type="button" className="sa-save-keep" disabled={busyAny} onClick={() => { tapSound(); setConfirming(null); }}>
                      Keep it
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div key={slot.slot} className="sa-save-row">
                <button
                  type="button"
                  className="sa-save-card"
                  disabled={busyAny}
                  onClick={() => {
                    if (slot.exists) onSelect(slot.slot);
                    else { tapSound(); setFarmName(""); setNaming(slot.slot); }
                  }}
                  aria-label={slot.exists ? `Open farm save ${slot.slot}` : `Start a new farm in save slot ${slot.slot}`}
                >
                  <span className="sa-save-card-icon"><StackAcresPixelIcon name={slot.exists ? "journal" : "plus"} /></span>
                  <span className="sa-save-card-copy">
                    <strong>{slot.exists ? (slot.name ?? `Farm ${slot.slot}`) : `Empty slot ${slot.slot}`}</strong>
                    <span>{busy ? "Opening farm…" : slot.exists ? (lastPlayed ? `Last played ${lastPlayed}` : "Your current farm") : "Start a new farm"}</span>
                  </span>
                  <span className="sa-save-card-action" aria-hidden="true">{busy ? "…" : "›"}</span>
                </button>
                {slot.exists && (
                  <button
                    type="button"
                    className="sa-save-delete-open"
                    disabled={busyAny}
                    onClick={() => { tapSound(); setConfirming(slot.slot); }}
                    aria-label={`Delete farm save ${slot.slot}`}
                  >
                    Delete
                  </button>
                )}
              </div>
            );
          })}
          {error && <p className="sa-save-error" role="alert">{error}</p>}
        </div>
      </section>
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
          <StackAcresKeyboardSettings />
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
