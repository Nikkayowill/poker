"use client";

import { openedAsApp } from "@/lib/pwa/installed";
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

const INSTALL_AVAILABLE = process.env.NEXT_PUBLIC_STACKACRES_INSTALL_AVAILABLE === "1";
const NUDGE_DONE_KEY = "stackacres.homeScreenNudge";
const INSTALL_NOTICE_COOKIE = "stackacres_install_seen";
const ICONS = { more: Ellipsis, dots: EllipsisVertical, menu: Menu, share: Share, add: PlusSquare, check: Check, open: ExternalLink };

function farmUrl(): string {
  const { host, origin } = window.location;
  return isStackAcresSiteHost(host) ? `${origin}/` : `${origin}/games/stackacres`;
}

/** The phone this is, or null when there is nothing to offer: a computer, the store app, or already added. */
function usePhone(): PhoneEnvironment | null {
  const [phone, setPhone] = useState<PhoneEnvironment | null>(null);
  useEffect(() => {
    if (!INSTALL_AVAILABLE) return;
    const timer = window.setTimeout(() => {
      if (Capacitor.isNativePlatform() || openedAsApp()) return;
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
      rememberInstallNotice();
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
            <p>Open StackAcres from its home screen icon for full-screen play.</p>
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
let noticeHandled = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setGuideAsked(next: boolean): void {
  guideAsked = next;
  listeners.forEach((listener) => listener());
}

function hasSeenInstallNotice(): boolean {
  if (noticeHandled || document.cookie.split(";").some((cookie) => cookie.trim() === `${INSTALL_NOTICE_COOKIE}=1`)) return true;
  try {
    return window.localStorage.getItem(NUDGE_DONE_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberInstallNotice(): void {
  noticeHandled = true;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${INSTALL_NOTICE_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  try {
    window.localStorage.setItem(NUDGE_DONE_KEY, "1");
  } catch {
    // The cookie and this page's state still remember the choice.
  }
  listeners.forEach((listener) => listener());
}

export function HomeScreenHost() {
  const phone = usePhone();
  const asked = useSyncExternalStore(subscribe, () => guideAsked, () => false);
  const seen = useSyncExternalStore(subscribe, hasSeenInstallNotice, () => false);
  useEffect(() => () => setGuideAsked(false), []);
  if (!phone) return null;

  const inApp = phone.browser === "in-app" && !seen;
  if (!asked && !inApp) return null;
  return (
    <HomeScreenGuide
      phone={phone}
      onClose={() => {
        if (phone.browser === "in-app") rememberInstallNotice();
        setGuideAsked(false);
      }}
    />
  );
}

export function HomeScreenButton({ className }: { className: string }) {
  const phone = usePhone();
  const seen = useSyncExternalStore(subscribe, hasSeenInstallNotice, () => false);
  if (!phone) return null;

  const showNotice = !seen && phone.browser !== "in-app";
  return (
    <div className="sa-a2hs-entry">
      <button
        type="button"
        className={className}
        onClick={() => {
          rememberInstallNotice();
          setGuideAsked(true);
        }}
      >
        <PlusSquare size={16} aria-hidden="true" />
        <span>
          Add to Home Screen
          {showNotice && <small className="sa-a2hs-message">Best played full screen</small>}
        </span>
      </button>
      {showNotice && (
        <button type="button" className="sa-a2hs-dismiss" onClick={rememberInstallNotice} aria-label="Dismiss install notice">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
