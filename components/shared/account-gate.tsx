"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAppShell } from "@/components/shell/app-shell";
import { selectSound } from "@/lib/audio/ui-sounds";
import { browserSessionStorage, reopenEntry } from "@/lib/profile/session-continuity";

/** Back to the sign-in screen, from wherever a guest finds they need an account. */
export function AccountButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="floor-play duel-open"
      onClick={() => {
        selectSound();
        reopenEntry(browserSessionStorage());
        router.push("/");
      }}
    >
      Sign in or create an account
    </button>
  );
}

/**
 * Around the button that stakes Gold against other players. The server refuses guests there
 * (lib/server/staked-entry.ts), so a guest gets the way to an account instead of a button that fails.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const { profile, profileLoading } = useAppShell();
  // While the profile is still loading nobody is known to be a guest.
  if (profile ? profile.isRegistered : profileLoading) return children;

  return (
    <div className="account-gate">
      <p className="duel-pot-note">
        Playing other people for Gold needs an account.{profile && " A new account keeps the Gold you have now."}
      </p>
      <AccountButton />
    </div>
  );
}
