"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { Check, Copy, Ellipsis, EllipsisVertical, ExternalLink, Menu, PlusSquare, Share, X } from "lucide-react";
import {
  betterBrowser,
  chromeIntentUrl,
  homeScreenSteps,
  leaveAppSteps,
  phoneEnvironment,
  type GuideStep,
  type PhoneEnvironment,
} from "@/lib/pwa/install-guide";
import { useFarmSite } from "@/components/shell/use-farm-site";
import { isStackAcresSiteHost, STACKACRES_SITE_ART } from "@/lib/stackacres/site";
import { keptInstallPrompt, onInstallPrompt, spendInstallPrompt } from "./install-event";

const NUDGE_DONE_KEY = "stackacres.homeScreenNudge";
const STAYED_KEY = "stackacres.stayedInApp";
const NUDGE_AFTER_MS = 3 * 60 * 1000;
const BUSY = ".driver-overlay, .profile-overlay, [aria-modal='true'], .is-fishing, .is-hunting, .sa-hunt-verdict, .sa-build-bar";
const ICONS = { more: Ellipsis, dots: EllipsisVertical, menu: Menu, share: Share, add: PlusSquare, check: Check, open: ExternalLink };

function farmUrl(): string {
  const { host, origin } = window.location;
  return isStackAcresSiteHost(host) ? `${origin}/` : `${origin}/games/stackacres`;
}

function onHomeScreen(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function stored(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function remember(key: string): void {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
  }
}

function stayedInApp(): boolean {
  try {
    return window.sessionStorage.getItem(STAYED_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberStayed(): void {
  try {
    window.sessionStorage.setItem(STAYED_KEY, "1");
  } catch {
  }
}

/** The phone this is, or null when there is nothing to offer: a computer, the store app, or already added. */
function usePhone(): PhoneEnvironment | null {
  const [phone, setPhone] = useState<PhoneEnvironment | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (Capacitor.isNativePlatform() || onHomeScreen()) return;
      setPhone(phoneEnvironment(window.navigator.userAgent, window.navigator.maxTouchPoints));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  return phone;
}

function Steps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="sa-a2hs-steps">
      {steps.map((step) => {
        const Icon = ICONS[step.icon];
        return (
          <li key={step.text}>
            <span className="sa-a2hs-step-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span>
              {step.text}
              {step.hint && <small>{step.hint}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function CopyLink({ browser }: { browser: string }) {
  const [copied, setCopied] = useState(false);
  const url = farmUrl();
  return (
    <div className="sa-a2hs-link">
      <p>Or copy the link and paste it into {browser}:</p>
      <code>{url}</code>
      <button
        type="button"
        className="sa-a2hs-button"
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => setCopied(false));
        }}
      >
        <Copy size={16} aria-hidden="true" /> {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

/** The guide for this phone. Full screen, because the player is reading it while using the browser's menus. */
function HomeScreenGuide({ phone, onClose }: { phone: PhoneEnvironment; onClose: () => void }) {
  const [prompt, setPrompt] = useState(keptInstallPrompt);
  const [added, setAdded] = useState(false);
  useEffect(() => onInstallPrompt(() => setPrompt(keptInstallPrompt())), []);

  const farmSite = useFarmSite();
  const elsewhere = betterBrowser(phone);
  // Only a prompt fired on StackAcres installs StackAcres; one kept from the menu would install StackChips.
  const oneTap = !elsewhere && (farmSite || prompt?.path.startsWith("/games/stackacres")) ? prompt?.event ?? null : null;

  const install = async () => {
    if (!oneTap) return;
    await oneTap.prompt();
    const { outcome } = await oneTap.userChoice;
    spendInstallPrompt();
    setPrompt(null);
    if (outcome === "accepted") {
      remember(NUDGE_DONE_KEY);
      setAdded(true);
    }
  };

  return (
    <div className="sa-a2hs" role="dialog" aria-modal="true" aria-labelledby="sa-a2hs-title">
      <div className="sa-a2hs-card">
        <button type="button" className="sa-a2hs-close" onClick={onClose} aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- the home screen icon itself */}
        <img src={farmSite ? STACKACRES_SITE_ART.icon192 : "/icons/stackacres-192.png"} width={64} height={64} alt="" className="sa-a2hs-icon" />
        <h2 id="sa-a2hs-title">
          {added ? "StackAcres is on your home screen" : elsewhere ? `Open this in ${elsewhere}` : "Add StackAcres to your home screen"}
        </h2>
        {added ? (
          <p>Close this browser and tap the new StackAcres icon, then turn your phone sideways.</p>
        ) : elsewhere ? (
          <>
            <p>This browser can&apos;t add StackAcres to your home screen.</p>
            {phone.browser === "in-app" && (
              <>
                {phone.os === "android" && (
                  <a className="sa-a2hs-button is-primary" href={chromeIntentUrl(farmUrl())}>
                    <ExternalLink size={16} aria-hidden="true" /> Open in Chrome
                  </a>
                )}
                <Steps steps={leaveAppSteps(phone)} />
              </>
            )}
            <CopyLink browser={elsewhere} />
          </>
        ) : (
          <>
            {!oneTap && <p className="sa-a2hs-upright">Hold your phone upright while you follow these.</p>}
            <p>It opens full screen from its own icon, like any other app. Nothing to download.</p>
            {oneTap ? (
              <button type="button" className="sa-a2hs-button is-primary" onClick={() => void install()}>
                <PlusSquare size={16} aria-hidden="true" /> Add StackAcres
              </button>
            ) : (
              <Steps steps={homeScreenSteps(phone)} />
            )}
          </>
        )}
        <button type="button" className="sa-a2hs-later" onClick={onClose}>
          {added ? "Done" : "Not now"}
        </button>
      </div>
    </div>
  );
}

let guideAsked = false;
const guideListeners = new Set<() => void>();

function setGuideAsked(next: boolean): void {
  guideAsked = next;
  guideListeners.forEach((listener) => listener());
}

function useGuideAsked(): boolean {
  return useSyncExternalStore(
    (listener) => {
      guideListeners.add(listener);
      return () => guideListeners.delete(listener);
    },
    () => guideAsked,
    () => false,
  );
}

export function HomeScreenHost() {
  const phone = usePhone();
  const asked = useGuideAsked();
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => () => setGuideAsked(false), []);
  if (!phone) return null;

  const inApp = phone.browser === "in-app" && !dismissed && !stayedInApp();
  if (!asked && !inApp) return null;
  return (
    <HomeScreenGuide
      phone={phone}
      onClose={() => {
        if (phone.browser === "in-app") rememberStayed();
        setDismissed(true);
        setGuideAsked(false);
      }}
    />
  );
}

export function HomeScreenButton({ className }: { className: string }) {
  const phone = usePhone();
  if (!phone) return null;
  return (
    <button type="button" className={className} onClick={() => setGuideAsked(true)}>
      <PlusSquare size={16} aria-hidden="true" /> Add to Home Screen
    </button>
  );
}

let playedMs = 0;

export function HomeScreenNudge() {
  const phone = usePhone();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!phone || stored(NUDGE_DONE_KEY)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      playedMs += 1000;
      // It waits its turn: never over the farm's own tutorial spotlight, an open pop-up, a fish on the line or a hunt.
      if (playedMs < NUDGE_AFTER_MS || document.querySelector(BUSY)) return;
      window.clearInterval(timer);
      setShow(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phone]);

  if (!phone || !show) return null;
  const done = () => {
    remember(NUDGE_DONE_KEY);
    setShow(false);
  };
  return (
    <aside className="sa-a2hs-nudge" aria-label="Add StackAcres to your home screen">
      <p>Keep your farm one tap away.</p>
      <button
        type="button"
        className="sa-cta"
        onClick={() => {
          done();
          setGuideAsked(true);
        }}
      >
        Show me how
      </button>
      <button type="button" className="sa-sheet-close" onClick={done}>
        Not now
      </button>
    </aside>
  );
}
