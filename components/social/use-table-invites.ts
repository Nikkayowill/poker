"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameSnapshot } from "@/lib/game/types";
import { refreshHub, subscribeHub } from "@/lib/hub/hub-poller";
import type { PlayerProfile } from "@/lib/profile/types";
import type { PendingTableInvite } from "@/lib/social/types";

const CLOCK_MS = 5_000;

export interface JoinedTable {
  game: GameSnapshot;
  persistence: string;
  profile: PlayerProfile;
}

export type InviteAnswer =
  | { status: "joined"; table: JoinedTable }
  | { status: "declined" }
  | { status: "failed"; error: string };

export async function answerTableInvite(inviteId: string, action: "accept" | "decline"): Promise<InviteAnswer> {
  const failure = "Could not answer that invite.";
  try {
    const response = await fetch(`/api/invites/${encodeURIComponent(inviteId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = (await response.json().catch(() => null)) as (Partial<JoinedTable> & { error?: string }) | null;
    if (!response.ok) return { status: "failed", error: data?.error ?? failure };
    if (action === "decline") return { status: "declined" };
    if (!data?.game || !data.profile) return { status: "failed", error: failure };
    return { status: "joined", table: { game: data.game, persistence: data.persistence ?? "", profile: data.profile } };
  } catch {
    return { status: "failed", error: failure };
  }
}

/** The invites still open to this player, and the one way to answer them. */
export function useTableInvites(onJoined?: (table: JoinedTable) => void) {
  const [invites, setInvites] = useState<PendingTableInvite[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [answering, setAnswering] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answered = useRef(new Set<string>());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const stopHub = subscribeHub(["invites"], (payload) => {
      // A poll that left before the answer landed still lists the invite.
      const open = payload.invites?.invites.filter((invite) => !answered.current.has(invite.id));
      if (open) setInvites(open);
    });
    const clock = window.setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => {
      mounted.current = false;
      stopHub();
      window.clearInterval(clock);
    };
  }, []);

  const answer = useCallback(async (inviteId: string, action: "accept" | "decline") => {
    if (answered.current.has(inviteId)) return;
    answered.current.add(inviteId);
    setAnswering(inviteId);
    setError(null);
    const result = await answerTableInvite(inviteId, action);
    // The seat is already paid for, so the table opens even if this panel has closed since.
    if (result.status === "joined") onJoined?.(result.table);
    // Still open as far as we know, so let the next poll offer it again.
    if (result.status === "failed") answered.current.delete(inviteId);
    if (!mounted.current) return;
    setAnswering(null);
    setInvites((current) => current.filter((invite) => invite.id !== inviteId));
    if (result.status === "failed") setError(result.error);
    // The lobby banner and the Friends panel each hold a copy of the list.
    void refreshHub(["invites"]);
  }, [onJoined]);

  return {
    invites: invites.filter((invite) => new Date(invite.expiresAt).getTime() > now),
    now,
    answering,
    error,
    dismissError: useCallback(() => setError(null), []),
    answer,
  };
}
