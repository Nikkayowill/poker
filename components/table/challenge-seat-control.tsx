"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { Swords, UserPlus, X } from "lucide-react";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { CHALLENGEABLE_DUELS } from "@/lib/pvp/duel-list";

export function ChallengeSeatControl({
  profileId,
  displayName,
}: {
  profileId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const [friendStatus, setFriendStatus] = useState<"idle" | "sending" | "sent" | "already_pending" | "already_friends" | "blocked" | "error">("idle");

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  const challenge = (game: string) => {
    selectSound();
    close();
    const params = new URLSearchParams({ challenge: profileId, name: displayName });
    navigateWithOrb(() => router.push(`/games/${game}?${params.toString()}`));
  };

  const addFriend = useCallback(async () => {
    selectSound();
    setFriendStatus("sending");
    try {
      const response = await fetch("/api/friends/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId }),
      });
      const data = (await response.json().catch(() => null)) as { status?: string } | null;
      if (!response.ok || !data?.status) {
        setFriendStatus("error");
        return;
      }
      if (data.status === "sent" || data.status === "already_pending" || data.status === "already_friends" || data.status === "blocked") {
        setFriendStatus(data.status);
      } else {
        setFriendStatus("error");
      }
    } catch {
      setFriendStatus("error");
    }
  }, [profileId]);

  const friendLabel: Record<typeof friendStatus, string> = {
    idle: "Add friend",
    sending: "Adding…",
    sent: "Friend request sent",
    already_pending: "Already pending",
    already_friends: "Already friends",
    blocked: "Can't add that player",
    error: "Couldn't send request",
  };

  return (
    <>
      <button
        type="button"
        className="seat-challenge-trigger"
        aria-label={`Challenge ${displayName} to a duel`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={(event) => {
          // Seats carry no click handler of their own today, but this stops
          // one from landing underneath the trigger later and firing twice.
          event.stopPropagation();
          tapSound();
          setOpen(true);
        }}
      >
        <Swords size={10} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          className="seat-challenge-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) close();
          }}
        >
          <div
            className="seat-challenge-panel"
            id={panelId}
            role="dialog"
            aria-modal="true"
            aria-label={`Challenge ${displayName}`}
          >
            <div className="seat-challenge-heading">
              <span>Challenge {displayName}</span>
              <button
                type="button"
                className="seat-challenge-close"
                onClick={() => { tapSound(); close(); }}
                aria-label="Cancel"
              >
                <X size={14} />
              </button>
            </div>
            <button
              type="button"
              className="seat-challenge-add-friend"
              disabled={friendStatus !== "idle" && friendStatus !== "error"}
              onClick={() => void addFriend()}
            >
              <UserPlus size={13} aria-hidden="true" />
              {friendLabel[friendStatus]}
            </button>
            <div className="seat-challenge-options">
              {CHALLENGEABLE_DUELS.map((duel) => (
                <button
                  key={duel.id}
                  type="button"
                  className="app-menu-item"
                  onClick={() => challenge(duel.id)}
                >
                  {duel.label}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
