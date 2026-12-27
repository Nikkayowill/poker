"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import clsx from "clsx";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import {
  FIRST_RUN_DONE,
  FIRST_RUN_STEPS,
  FIRST_RUN_STORAGE_KEY,
  firstRunProgressLabel,
  nextFirstRunStep,
  shouldShowFirstRun,
} from "@/lib/lobby/first-run";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  browserPreferenceStorage,
  readStoredPreference,
  writeStoredPreference,
} from "@/lib/profile/stored-preference";

const noSubscribe = () => () => {};

const serverSnapshot = () => null;

function readRetirementFlag(): string | null {
  return readStoredPreference(browserPreferenceStorage(), {
    key: FIRST_RUN_STORAGE_KEY,
    parse: (raw) => raw,
  });
}

export function FirstRunStrip({
  onTakeSeat,
  profile,
}: {
  onTakeSeat: () => void;
  profile: PlayerProfile;
}) {
  const stored = useSyncExternalStore(noSubscribe, readRetirementFlag, serverSnapshot);
  const [retiredNow, setRetiredNow] = useState(false);
  const [index, setIndex] = useState(0);

  const retire = useCallback(() => {
    setRetiredNow(true);
    writeStoredPreference(browserPreferenceStorage(), FIRST_RUN_STORAGE_KEY, FIRST_RUN_DONE);
  }, []);

  const advance = () => {
    const next = nextFirstRunStep(index);
    if (next === null) retire();
    else setIndex(next);
  };

  if (retiredNow) return null;
  if (!shouldShowFirstRun(stored, profile.isRegistered)) return null;

  const step = FIRST_RUN_STEPS[Math.min(index, FIRST_RUN_STEPS.length - 1)];
  if (!step) return null;

  return (
    <section className="first-run" aria-label="Getting started">
      <header className="first-run-head">
        <span className="lobby-kicker">Start here</span>
        <span className="first-run-count">{firstRunProgressLabel(index)}</span>
      </header>

      <p className="first-run-body">{step.body}</p>

      <div className="first-run-actions">
        {step.action.kind === "link" ? (
          <Link className="first-run-go" href={step.action.href} onClick={() => { tapSound(); retire(); }}>
            {step.actionLabel}
          </Link>
        ) : (
          <button
            type="button"
            className="first-run-go"
            onClick={() => {
              selectSound();
              retire();
              onTakeSeat();
            }}
          >
            {step.actionLabel}
          </button>
        )}
        <button type="button" className="first-run-next" onClick={() => { tapSound(); advance(); }}>
          {step.nextLabel}
        </button>
      </div>

      <div className="first-run-ticks" aria-hidden="true">
        {FIRST_RUN_STEPS.map((each, position) => (
          <span key={each.id} className={clsx("first-run-tick", position <= index && "is-done")} />
        ))}
      </div>
    </section>
  );
}

export function retireFirstRunStrip(): void {
  const storage = browserPreferenceStorage();
  const already = readStoredPreference(storage, {
    key: FIRST_RUN_STORAGE_KEY,
    parse: (raw) => raw,
  });
  if (already === FIRST_RUN_DONE) return;
  writeStoredPreference(storage, FIRST_RUN_STORAGE_KEY, FIRST_RUN_DONE);
}
