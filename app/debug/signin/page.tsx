'use client';

import { useState } from 'react';
import type { PlayerProfile } from '@/lib/profile/types';
import { AccountEntryCard } from '@/components/auth/account-entry-card';
import { EntryHero } from '@/components/auth/entry-hero';
import './signin-debug.css';

const FAKE_PROFILE = { displayName: 'Kayo', isRegistered: true } as unknown as PlayerProfile;

type PreviewState = 'signed-out' | 'checking' | 'signed-in' | 'error' | 'no-accounts';

const STATES: { id: PreviewState; label: string }[] = [
  { id: 'signed-out', label: 'Signed out' },
  { id: 'checking', label: 'Checking session' },
  { id: 'signed-in', label: 'Signed in' },
  { id: 'error', label: 'Error message' },
  { id: 'no-accounts', label: 'Accounts unavailable' },
];

const SLIDERS: {
  group: string;
  key: string;
  label: string;
  selector: string;
  prop: string;
  min: number;
  max: number;
  def: number;
  unit: 'px' | '%';
}[] = [
  { group: 'Character lineup', key: '--dbg-hero-top', label: 'Vertical position', selector: '.entry-hero', prop: 'top', min: 0, max: 220, def: 40, unit: 'px' },
  { group: 'Character lineup', key: '--dbg-hero-width', label: 'Box width', selector: '.entry-hero', prop: 'width', min: 260, max: 420, def: 371, unit: 'px' },
  { group: 'Character lineup', key: '--dbg-hero-height', label: 'Box height', selector: '.entry-hero', prop: 'height', min: 140, max: 320, def: 230, unit: 'px' },
  { group: 'Character lineup', key: '--dbg-hero-center-width', label: 'Center character width', selector: '.entry-hero-center', prop: 'width', min: 25, max: 60, def: 40, unit: '%' },
  { group: 'Character lineup', key: '--dbg-hero-side-width', label: 'Side characters width', selector: '.entry-hero-side', prop: 'width', min: 20, max: 50, def: 34, unit: '%' },
  { group: 'Character lineup', key: '--dbg-hero-side-height', label: 'Side characters height', selector: '.entry-hero-side', prop: 'height', min: 50, max: 100, def: 82, unit: '%' },
  { group: 'Logo', key: '--dbg-logo-width', label: 'Width', selector: '.entry-logo', prop: 'width', min: 200, max: 420, def: 340, unit: 'px' },
  { group: 'Logo', key: '--dbg-logo-margin', label: 'Bottom spacing', selector: '.entry-logo', prop: 'margin-bottom', min: 0, max: 40, def: 3, unit: 'px' },
  { group: 'Headline text', key: '--dbg-title-size', label: 'Title size', selector: '.account-entry-card h1', prop: 'font-size', min: 18, max: 44, def: 25, unit: 'px' },
  { group: 'Headline text', key: '--dbg-desc-size', label: 'Description size', selector: '.account-entry-card > .entry-head > p:not(.account-entry-status)', prop: 'font-size', min: 10, max: 20, def: 13, unit: 'px' },
  { group: 'Buttons', key: '--dbg-actions-gap', label: 'Gap between buttons', selector: '.account-entry-actions', prop: 'gap', min: 0, max: 24, def: 9, unit: 'px' },
  { group: 'Buttons', key: '--dbg-actions-margin', label: 'Space above buttons', selector: '.account-entry-actions', prop: 'margin-top', min: 0, max: 40, def: 8, unit: 'px' },
  { group: 'Buttons', key: '--dbg-button-height', label: 'Button height', selector: '.account-primary-action, .account-oauth-action, .account-guest-action, .account-email-toggle', prop: 'min-height', min: 36, max: 64, def: 48, unit: 'px' },
  { group: 'Buttons', key: '--dbg-button-px', label: 'Button side padding', selector: '.account-primary-action, .account-oauth-action, .account-guest-action, .account-email-toggle', prop: 'padding-left/right', min: 8, max: 32, def: 12, unit: 'px' },
  { group: 'Buttons', key: '--dbg-button-text', label: 'Button text size', selector: '.account-primary-action, .account-oauth-action, .account-guest-action, .account-email-toggle', prop: 'font-size', min: 12, max: 20, def: 15, unit: 'px' },
  { group: 'Page frame', key: '--dbg-page-pad-top', label: 'Space above form', selector: '.account-entry-page', prop: 'padding-top (before --safe-top)', min: 60, max: 260, def: 198, unit: 'px' },
  { group: 'Page frame', key: '--dbg-page-pad-bottom', label: 'Space below form', selector: '.account-entry-page', prop: 'padding-bottom (before --safe-bottom)', min: 0, max: 220, def: 40, unit: 'px' },
  { group: 'Page frame', key: '--dbg-footer-pad', label: 'Legal-links bar padding', selector: '.entry-footer', prop: 'padding-top', min: 0, max: 32, def: 6, unit: 'px' },
];

export default function SignInDebugPage() {
  const [state, setState] = useState<PreviewState>('signed-out');
  const [remember, setRemember] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Only the vars a slider has actually touched -- everything else stays on
  // its real-CSS fallback, so "Copy CSS" only ever prints real changes.
  const [touched, setTouched] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const [activeGroup, setActiveGroup] = useState(SLIDERS[0].group);

  const setVar = (key: string, value: number, unit: 'px' | '%') => {
    document.documentElement.style.setProperty(key, `${value}${unit}`);
    setTouched((prev) => ({ ...prev, [key]: value }));
  };

  const resetAll = () => {
    for (const s of SLIDERS) document.documentElement.style.removeProperty(s.key);
    setTouched({});
  };

  const copyCSS = async () => {
    const bySelector = new Map<string, string[]>();
    for (const s of SLIDERS) {
      if (!(s.key in touched)) continue;
      const lines = bySelector.get(s.selector) ?? [];
      const props = s.prop === 'padding-left/right' ? ['padding-left', 'padding-right'] : [s.prop.split(' ')[0]];
      for (const prop of props) lines.push(`  ${prop}: ${touched[s.key]}${s.unit};`);
      bySelector.set(s.selector, lines);
    }
    const blocks = [...bySelector.entries()]
      .map(([selector, lines]) => `${selector} {\n${lines.join('\n')}\n}`)
      .join('\n\n');
    const css = blocks || '/* Nothing moved yet -- drag a slider first. */';
    await navigator.clipboard.writeText(css);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const groups = [...new Set(SLIDERS.map((s) => s.group))];

  return (
    <div className="signin-debug-root">
      <style>{OVERRIDE_CSS}</style>

      <div className="signin-debug-bar" role="toolbar" aria-label="Preview state">
        {STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={state === s.id ? 'is-active' : undefined}
            onClick={() => setState(s.id)}
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          className={drawerOpen ? 'is-active adjust-toggle' : 'adjust-toggle'}
          onClick={() => setDrawerOpen((open) => !open)}
        >
          🎚️ Adjust
        </button>
      </div>

      {drawerOpen && (
        <div className="signin-debug-drawer">
          <div className="signin-debug-drawer-actions">
            <button type="button" onClick={resetAll}>Reset all</button>
            <button type="button" className="primary" onClick={copyCSS}>
              {copied ? 'Copied ✓' : 'Copy CSS'}
            </button>
          </div>
          <div className="signin-debug-tabs" role="tablist" aria-label="Slider group">
            {groups.map((group) => (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={activeGroup === group}
                className={activeGroup === group ? 'is-active' : undefined}
                onClick={() => setActiveGroup(group)}
              >
                {group}
              </button>
            ))}
          </div>
          <div className="signin-debug-group">
            {SLIDERS.filter((s) => s.group === activeGroup).map((s) => {
              const value = touched[s.key] ?? s.def;
              return (
                <label className="signin-debug-slider" key={s.key}>
                  <span className="signin-debug-slider-row">
                    <span>{s.label}</span>
                    <code>{value}{s.unit}</code>
                  </span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={value}
                    onChange={(e) => setVar(s.key, Number(e.target.value), s.unit)}
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="app-root">
        <div className="entry-sky app-entry-sky" aria-hidden="true">
          <span className="entry-orb" />
          <span className="entry-orb" />
          <span className="entry-orb" />
          <span className="entry-orb" />
          <span className="entry-orb" />
        </div>
        <main className="account-entry-page">
          <EntryHero />
          <AccountEntryCard
            ready={state !== 'checking'}
            accountsAvailable={state !== 'no-accounts'}
            pending={false}
            profile={state === 'signed-in' ? FAKE_PROFILE : null}
            remember={remember}
            error={state === 'error' ? 'That email or password is not right. Try again.' : null}
            onRememberChange={setRemember}
            onSignIn={() => {}}
            onEmailSignIn={() => {}}
            onEmailSignUp={() => {}}
            onForgotPassword={() => {}}
            onContinueAccount={() => {}}
            onContinueAsGuest={() => {}}
            onSignOut={() => {}}
          />
        </main>
      </div>
    </div>
  );
}

const OVERRIDE_CSS = `
.entry-hero {
  top: var(--dbg-hero-top, 40px) !important;
  width: var(--dbg-hero-width, 371px) !important;
  height: var(--dbg-hero-height, 230px) !important;
}
.entry-hero-center { width: var(--dbg-hero-center-width, 40%) !important; }
.entry-hero-side {
  width: var(--dbg-hero-side-width, 34%) !important;
  height: var(--dbg-hero-side-height, 82%) !important;
}
.entry-logo {
  width: var(--dbg-logo-width, 340px) !important;
  margin-bottom: var(--dbg-logo-margin, 3px) !important;
}
.account-entry-card h1 { font-size: var(--dbg-title-size, 25px) !important; }
.account-entry-card > .entry-head > p:not(.account-entry-status) {
  font-size: var(--dbg-desc-size, 13px) !important;
}
.account-entry-actions {
  gap: var(--dbg-actions-gap, 9px) !important;
  margin-top: var(--dbg-actions-margin, 8px) !important;
}
.account-primary-action, .account-oauth-action, .account-guest-action, .account-email-toggle {
  min-height: var(--dbg-button-height, 48px) !important;
  padding-left: var(--dbg-button-px, 12px) !important;
  padding-right: var(--dbg-button-px, 12px) !important;
  font-size: var(--dbg-button-text, 15px) !important;
}
.account-entry-page {
  padding-top: var(--dbg-page-pad-top, 198px) !important;
  padding-bottom: var(--dbg-page-pad-bottom, 40px) !important;
}
.entry-footer { padding-top: var(--dbg-footer-pad, 6px) !important; }
`;
