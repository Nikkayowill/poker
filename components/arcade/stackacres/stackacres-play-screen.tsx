"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { startAmbience, stopAmbience } from "@/lib/audio/stackacres-ambience";
import { useAppShell } from "@/components/shell/app-shell";
import { useFarmSite } from "@/components/shell/use-farm-site";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { useFloorBack } from "@/components/arcade/floor-back-link";
import { BetaSpots } from "@/components/stackacres-beta-spots";
import { StackAcresLogo } from "@/components/brand/stackacres-logo";
import { ProfileModal } from "@/components/profile/profile-modal";
import type { PlayerProfile } from "@/lib/profile/types";
import { StackAcresCookieNotice } from "./stackacres-cookie-notice";
import { HomeScreenButton } from "@/components/pwa/stackacres-home-screen";
import { StackAcresBuzzSetting, StackAcresKeyboardSettings, StackAcresStickSideSetting } from "../stackacres-td/controls-settings";
import { StackAcresFullscreenRow } from "./fullscreen-controls";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";
import { StackAcresBetaPanel } from "./stackacres-beta-panel";
import { StackAcresAccount } from "./stackacres-account";
import { neverPlayed } from "@/lib/stackacres/intro";
import { dropCachedStackAcresView } from "@/lib/stackacres/save-visit";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

interface StackAcresPlayScreenProps {
  notice: string | null;
  musicEnabled: boolean;
  toggleMenuMusic: () => void;
  /** `firstFarm` is a player with no other farm behind them. */
  onStart: (newSlot: boolean, firstFarm: boolean) => void;
  /** Loads the save just picked, and settles once it is on hand or failed. Nothing of a farm is read before this. */
  onSaveChosen: (save: string) => Promise<void>;
  willOpen: (newSlot: boolean) => boolean;
  profile: PlayerProfile | null;
  onProfileSaved: (profile: PlayerProfile) => void;
}

type MenuView = "access" | "root" | "settings" | "profile" | "credits" | "saves";
type FarmSaveSlot = { generation: string; slot: number; exists: boolean; name: string | null; lastPlayedAt: string | null; farmRevision: number };

const PLAY_TO_BLACK_MS = 520;

export function StackAcresPlayScreen({ notice, musicEnabled, toggleMenuMusic, onStart, onSaveChosen, willOpen, profile, onProfileSaved }: StackAcresPlayScreenProps) {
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
  const { soundEnabled, toggleSound: toggleAppSound } = useAppShell();
  const leave = useFloorBack();
  const farmSite = useFarmSite();

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const startFarm = (newSlot: boolean, firstFarm: boolean) => {
    if (isStarting) return;
    setIsStarting(true);
    // The opening starts on black; fading to clear would show the app behind it for a moment.
    const opening = willOpen(newSlot);
    setToBlack(opening);
    setIsActive(false);
    transitionTimerRef.current = setTimeout(() => {
      transitionTimerRef.current = null;
      onStart(newSlot, firstFarm);
    }, opening ? PLAY_TO_BLACK_MS : 300);
  };

  const openSaves = useCallback(() => {
    setSaveSlotsLoading(true);
    setSaveSlotsError(null);
    setMenu("saves");
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("beta") && !url.searchParams.has("entered")) return;
    const timer = window.setTimeout(() => {
      url.searchParams.delete("beta");
      url.searchParams.delete("entered");
      window.history.replaceState(window.history.state, "", url);
      setMenu("access");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (menu !== "saves") return;
    let active = true;
    void fetch("/api/stackacres/save-slots", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as { slots?: FarmSaveSlot[]; error?: string } | null;
        if (active && response.status === 401) return setMenu("access");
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
    // Started inside the tap, before any await: iOS suspends a context built after the gesture.
    startAmbience();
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
      await onSaveChosen(`${slot}:${save.generation}`);
      startFarm(neverPlayed(save), saveSlots.every(neverPlayed));
    } catch (error) {
      stopAmbience();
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
    setMenu(view);
  };

  return (
    <div className={clsx("sa-play-screen", { "is-fading": !isActive && !toBlack, "is-fading-dark": !isActive && toBlack })}>
      <div className="sa-play-content" inert={menu !== "root"}>
        <h1 className="sr-only">StackAcres</h1>
        <StackAcresLogo variant="wordmark" fetchPriority="high" className="sa-play-logo" aria-hidden="true" alt="" />
        <nav className="sa-play-menu" aria-label="StackAcres">
          <BetaSpots />
          <button
            type="button"
            className="sa-play-go"
            aria-label={isStarting ? "Loading" : "Play"}
            disabled={isStarting}
            aria-busy={isStarting}
            onClick={() => open("access")}
          >
            {isStarting ? "LOADING…" : "PLAY"}
          </button>
          <HomeScreenButton className="sa-a2hs-title-action" />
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
          {farmSite ? <StackAcresAccount className="sa-play-item" /> : (
            <button
              type="button"
              className="sa-play-item"
              onClick={() => {
                leave();
              }}
            >
              <StackAcresPixelIcon name="back" />
              Back to StackChips
            </button>
          )}
        </nav>
        <div className="sa-site-legal">
          <StackAcresCookieNotice farmSite={farmSite} />
          {farmSite && (
            <p className="sa-site-legal-links">
              <a className="sa-site-privacy" href={`${STACKCHIPS_ORIGIN}/legal/privacy`}>Privacy</a>
              <a href={`${STACKCHIPS_ORIGIN}/legal/terms`}>Terms</a>
              <a href={`${STACKCHIPS_ORIGIN}/help`}>Help</a>
              <a href={`${STACKCHIPS_ORIGIN}/legal/support`}>Support</a>
            </p>
          )}
        </div>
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

      {menu === "access" && <StackAcresBetaPanel onApproved={openSaves} onClose={() => setMenu("root")} />}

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
            const fresh = neverPlayed(slot);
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
                    <button type="button" className="sa-save-keep" disabled={busyAny} onClick={() => { setNaming(null); }}>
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
                  <strong>Delete {slot.name ?? `Farm ${slot.slot}`}?</strong>
                  <span>Its land, animals, items and progress are erased for good. Your chips and account stay.</span>
                  <div className="sa-save-confirm-actions">
                    <button type="button" className="sa-save-delete" disabled={busyAny} onClick={() => void onDelete(slot.slot).then(() => setConfirming(null))}>
                      {deleting ? "Deleting…" : "Delete farm"}
                    </button>
                    <button type="button" className="sa-save-keep" disabled={busyAny} onClick={() => { setConfirming(null); }}>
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
                    else { setFarmName(""); setNaming(slot.slot); }
                  }}
                  aria-label={!fresh ? `Open farm save ${slot.slot}` : `Start a new farm in save slot ${slot.slot}`}
                >
                  <span className="sa-save-card-icon"><StackAcresPixelIcon name={fresh ? "plus" : "journal"} /></span>
                  <span className="sa-save-card-copy">
                    <strong>{slot.exists ? (slot.name ?? `Farm ${slot.slot}`) : `Empty slot ${slot.slot}`}</strong>
                    <span>{busy ? "Opening farm…" : fresh ? "Start a new farm" : lastPlayed ? `Last played ${lastPlayed}` : "Ready to play"}</span>
                  </span>
                  <span className="sa-save-card-action" aria-hidden="true">{busy ? "…" : "›"}</span>
                </button>
                {!fresh && (
                  <button
                    type="button"
                    className="sa-save-delete-open"
                    disabled={busyAny}
                    onClick={() => { setConfirming(slot.slot); }}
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
              onToggleMenuMusic();
            }}
          >
            <StackAcresPixelIcon name={musicEnabled ? "sound" : "mute"} />
            <span className="sa-settings-row-label">Farm music</span>
            <span className="sa-settings-row-value">{musicEnabled ? "On" : "Off"}</span>
          </button>
          <button type="button" className="sa-settings-row" disabled={!profileReady} onClick={onEditProfile}>
            <StackAcresPixelIcon name="journal" />
            <span className="sa-settings-row-label">Player profile</span>
            <span className="sa-settings-row-value">Edit</span>
          </button>
          <StackAcresFullscreenRow />
          <StackAcresStickSideSetting />
          <StackAcresBuzzSetting />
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
          <h3>Music</h3>
          <p>The Seasons Music Pack by Micah Fischer.</p>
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
