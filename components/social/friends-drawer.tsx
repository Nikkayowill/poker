"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { Check, Copy, RotateCw, Send, Spade, UserMinus, UserPlus, X } from "lucide-react";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { useClipboardCopy } from "@/components/use-clipboard-copy";
import { AccountButton } from "@/components/shared/account-gate";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { subscribeHub } from "@/lib/hub/hub-poller";
import type { GameSnapshot, PublicSeat } from "@/lib/game/types";
import { TIER_CONFIG } from "@/lib/game/tiers";
import type { HeadsUpTableView } from "@/lib/server/heads-up-service";
import { formatRecord } from "@/lib/leaderboard/contract";
import { CHALLENGEABLE_DUELS } from "@/lib/pvp/duel-list";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import type { AvatarPreset, PlayerProfile } from "@/lib/profile/types";
import type {
  FriendSummary,
  FriendsOverview,
  PendingRequest,
  PendingTableInvite,
  RecentOpponent,
} from "@/lib/social/types";

const EMPTY: FriendsOverview = { friends: [], incoming: [], outgoing: [], recentOpponents: [] };

const SIGNED_OUT_STATUS = 401;
const GUEST_STATUS = 403;

const INVITE_POLL_MS = 15_000;

type Gate = "none" | "signed-out" | "guest";

function expiresIn(expiresAt: string, now: number): string {
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return "Expired";
  const minutes = Math.floor(remaining / 60_000);
  return minutes >= 1 ? `${minutes}m left` : `${Math.max(1, Math.ceil(remaining / 1000))}s left`;
}

function suggestedWager(record: FriendSummary["duelRecord"]): number {
  return MIN_DUEL_STAKE + 500 * (record?.wins ?? 0);
}

function DuelRecordBadge({ record }: { record: NonNullable<FriendSummary["duelRecord"]> }) {
  if (record.wins === 0 && record.losses === 0 && record.draws === 0) return null;
  return (
    <span className="friend-duel-record" title={`${record.wins} won, ${record.losses} lost against them`}>
      {formatRecord(record.wins, record.losses, record.draws)}
    </span>
  );
}

function Avatar({ person }: { person: FriendSummary | PendingRequest | TableSeatPerson | RecentOpponent }) {
  return <ProfileAvatar profile={{ ...person, avatarCosmetic: "" }} />;
}

interface TableSeatPerson {
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  avatarPreset: AvatarPreset;
  accent: string;
}

function RecentOpponentRow(
  { person, busy, onAdd }: { person: RecentOpponent; busy: boolean; onAdd: () => void },
) {
  return (
    <div className="friend-row">
      <Avatar person={person} />
      <div className="friend-identity">
        <strong>
          {person.displayName}
          <DuelRecordBadge record={person.duelRecord} />
        </strong>
        <small>You&rsquo;ve played before</small>
      </div>
      <div className="friend-actions">
        <button
          type="button"
          className="friend-invite"
          disabled={busy}
          onClick={onAdd}
          aria-label={`Add ${person.displayName} as a friend`}
        >
          <UserPlus size={13} aria-hidden="true" />
          Add friend
        </button>
      </div>
    </div>
  );
}

interface FriendsDrawerProps {
  onClose: () => void;
  inviteGameId?: string | null;
  onJoinedTable?: (payload: { game: GameSnapshot; profile: PlayerProfile }) => void;
  tableSeats?: PublicSeat[];
}

export function FriendsDrawer({ onClose, inviteGameId, onJoinedTable, tableSeats }: FriendsDrawerProps) {
  const router = useRouter();
  const [overview, setOverview] = useState<FriendsOverview>(EMPTY);
  const [invites, setInvites] = useState<PendingTableInvite[]>([]);
  const [headsUpInvites, setHeadsUpInvites] = useState<HeadsUpTableView[]>([]);
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate>("none");
  /** This player's own reusable "add me" code, fetched alongside the overview. Null until it has loaded. */
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const { copiedValue: copiedInviteUrl, copy: copyInviteUrl } = useClipboardCopy();
  const [redeemValue, setRedeemValue] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const drawerRef = useRef<HTMLElement | null>(null);
  const mounted = useRef(true);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = (loadSeq.current += 1);
    // Re-check after every await: parsing the body is a second suspension point a newer load can win.
    const current = () => mounted.current && seq === loadSeq.current;
    try {
      const response = await fetch("/api/friends", { cache: "no-store" });
      if (!current()) return;
      if (response.status === SIGNED_OUT_STATUS || response.status === GUEST_STATUS) {
        setGate(response.status === GUEST_STATUS ? "guest" : "signed-out");
        setOverview(EMPTY);
        setError(null);
        return;
      }
      if (!response.ok) throw new Error("Could not load your friends.");
      const data = (await response.json()) as FriendsOverview;
      if (!current()) return;
      setOverview(data);
      setGate("none");
      setError(null);
    } catch {
      if (!current()) return;
      setError("Could not load your friends.");
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  const loadInviteCode = useCallback(async () => {
    try {
      const response = await fetch("/api/friends/invite-code", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { code: string };
      if (mounted.current) setInviteCode(data.code);
    } catch {
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const timer = window.setTimeout(() => {
      void load();
      void loadInviteCode();
    }, 0);

    const stopHub = subscribeHub(["invites", "headsUp"], (payload) => {
      if (!mounted.current) return;
      if (payload.invites) setInvites(payload.invites.invites);
      if (payload.headsUp) setHeadsUpInvites(payload.headsUp.invites);
    });

    const countdown = window.setInterval(() => setNow(Date.now()), INVITE_POLL_MS);

    return () => {
      mounted.current = false;
      window.clearTimeout(timer);
      window.clearInterval(countdown);
      stopHub();
    };
  }, [load, loadInviteCode]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Captured now because the cleanup below runs after React has already
    // detached the node, at which point drawerRef.current is null.
    const drawer = drawerRef.current;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !drawerRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (!drawer || drawer.contains(document.activeElement)) {
        opener?.focus?.();
      }
    };
  }, []);

  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);

  const mutate = useCallback(async (key: string, request: () => Promise<Response>, failure: string) => {
    setBusy((current) => new Set(current).add(key));
    try {
      const response = await request();
      if (!mounted.current) return;
      if (!response.ok) {
        setError(failure);
        return;
      }
      setError(null);
      await load();
    } catch {
      if (mounted.current) setError(failure);
    } finally {
      if (!mounted.current) return;
      setBusy((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }, [load]);

  const unfriend = (profileId: string) => mutate(
    profileId,
    () => fetch(`/api/friends?profileId=${encodeURIComponent(profileId)}`, { method: "DELETE" }),
    "Could not remove that friend.",
  );

  const respond = (requestId: string, action: "accept" | "decline" | "cancel") => mutate(
    requestId,
    () => fetch(`/api/friends/requests/${encodeURIComponent(requestId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }),
    "Could not update that request.",
  );

  const invite = useCallback(async (profileId: string) => {
    if (!inviteGameId) return;
    const key = `invite:${profileId}`;
    setBusy((current) => new Set(current).add(key));
    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId, gameId: inviteGameId }),
      });
      if (!mounted.current) return;
      const data = (await response.json().catch(() => null)) as { status?: string; error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Could not send that invite.");
        return;
      }
      if (data?.status === "sent" || data?.status === "already_pending") {
        setInvited((current) => new Set(current).add(profileId));
        setError(null);
        return;
      }
      setError("That player can't be invited right now.");
    } catch {
      if (mounted.current) setError("Could not send that invite.");
    } finally {
      if (!mounted.current) return;
      setBusy((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }, [inviteGameId]);

  const addFriend = useCallback(async (profileId: string) => {
    setBusy((current) => new Set(current).add(profileId));
    try {
      const response = await fetch("/api/friends/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId }),
      });
      if (!mounted.current) return;
      const data = (await response.json().catch(() => null)) as { status?: string; error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Could not send that friend request.");
        return;
      }
      if (data?.status === "blocked") {
        setError("That player can't be friended right now.");
        return;
      }
      setError(null);
      await load();
    } catch {
      if (mounted.current) setError("Could not send that friend request.");
    } finally {
      if (!mounted.current) return;
      setBusy((current) => {
        const next = new Set(current);
        next.delete(profileId);
        return next;
      });
    }
  }, [load]);

  const inviteUrl = inviteCode && typeof window !== "undefined"
    ? `${window.location.origin}/?friend=${inviteCode}`
    : null;
  const codeCopied = inviteUrl !== null && copiedInviteUrl === inviteUrl;

  const copyInviteLink = useCallback(() => {
    if (inviteUrl) void copyInviteUrl(inviteUrl);
  }, [inviteUrl, copyInviteUrl]);

  const regenerateInviteCode = useCallback(async () => {
    setBusy((current) => new Set(current).add("invite-code"));
    try {
      const response = await fetch("/api/friends/invite-code", { method: "POST" });
      if (!mounted.current) return;
      if (!response.ok) {
        setError("Could not create a new invite code.");
        return;
      }
      const data = (await response.json()) as { code: string };
      setInviteCode(data.code);
      setError(null);
    } catch {
      if (mounted.current) setError("Could not create a new invite code.");
    } finally {
      if (!mounted.current) return;
      setBusy((current) => {
        const next = new Set(current);
        next.delete("invite-code");
        return next;
      });
    }
  }, []);

  const submitRedeem = useCallback(async (event: FormEvent) => {
    event.preventDefault();
    const code = redeemValue.trim();
    if (!code || redeeming) return;
    selectSound();
    setRedeeming(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/friends/invite-code/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!mounted.current) return;
      const data = (await response.json().catch(() => null)) as { status?: string; error?: string } | null;
      if (!response.ok) {
        setError(data?.error ?? "Could not add that friend.");
        return;
      }
      switch (data?.status) {
        case "friended":
          setRedeemValue("");
          setNotice("Friend added.");
          await load();
          break;
        case "already_friends":
          setRedeemValue("");
          setNotice("You're already friends.");
          break;
        case "self":
          setError("That's your own invite code.");
          break;
        case "blocked":
          setError("That player can't be friended right now.");
          break;
        default:
          break;
      }
    } catch {
      if (mounted.current) setError("Could not add that friend.");
    } finally {
      if (mounted.current) setRedeeming(false);
    }
  }, [redeemValue, redeeming, load]);

  const answerInvite = useCallback(async (inviteId: string, action: "accept" | "decline") => {
    setBusy((current) => new Set(current).add(inviteId));
    try {
      const response = await fetch(`/api/invites/${encodeURIComponent(inviteId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json().catch(() => null)) as
        | { status?: string; error?: string; game?: GameSnapshot; profile?: PlayerProfile }
        | null;
      if (!mounted.current) return;
      if (!response.ok) {
        setError(data?.error ?? "Could not answer that invite.");
        setInvites((current) => current.filter((row) => row.id !== inviteId));
        return;
      }
      setError(null);
      setInvites((current) => current.filter((row) => row.id !== inviteId));
      if (action === "accept" && data?.game && data.profile) {
        onJoinedTable?.({ game: data.game, profile: data.profile });
      }
    } catch {
      if (mounted.current) setError("Could not answer that invite.");
    } finally {
      if (!mounted.current) return;
      setBusy((current) => {
        const next = new Set(current);
        next.delete(inviteId);
        return next;
      });
    }
  }, [onJoinedTable]);

  /** Only the invites still worth offering; the poll is 15s and a row can lapse inside one. */
  const liveInvites = invites.filter((row) => new Date(row.expiresAt).getTime() > now);
  const total = overview.friends.length + overview.incoming.length + overview.outgoing.length;

  const known = new Set([
    ...overview.friends.map((person) => person.profileId),
    ...overview.incoming.map((person) => person.profileId),
    ...overview.outgoing.map((person) => person.profileId),
  ]);
  const atTable: TableSeatPerson[] = (tableSeats ?? [])
    .filter((seat) => seat.profileId && !seat.isMine && !known.has(seat.profileId))
    .map((seat) => ({
      profileId: seat.profileId as string,
      displayName: seat.name,
      initials: seat.initials,
      avatarUrl: seat.avatarUrl,
      avatarPreset: seat.avatarPreset as AvatarPreset,
      accent: seat.accent,
    }));

  return (
    <div
      className="history-overlay"
      role="presentation"
      onMouseDown={onBackdropMouseDown}
    >
      <aside
        ref={drawerRef}
        className="history-drawer friends-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Friends"
      >
        <div className="panel-heading">
          <div>
            <span>YOUR TABLE</span>
            <strong>Friends</strong>
          </div>
          <button ref={closeButtonRef} className="modal-close" onClick={() => { tapSound(); onClose(); }} aria-label="Close friends">
            <X size={16} />
          </button>
        </div>

        <div className="friends-list">
          {error && <p className="friends-error" role="alert">{error}</p>}
          {notice && <p className="friends-notice" role="status">{notice}</p>}

          {gate === "none" && (
            <section className="friends-section friends-invite-code" aria-label="Add a friend by code">
              <h3>Add a friend</h3>
              <div className="invite-code-row">
                <span className="invite-code-value">{inviteCode ?? "Loading…"}</span>
                <button
                  type="button"
                  className="invite-code-copy"
                  disabled={!inviteCode}
                  onClick={() => { selectSound(); void copyInviteLink(); }}
                  aria-label="Copy your invite link"
                >
                  {codeCopied ? <><Check size={13} aria-hidden="true" />Copied</> : <><Copy size={13} aria-hidden="true" />Copy link</>}
                </button>
                <button
                  type="button"
                  className="invite-code-regenerate"
                  disabled={busy.has("invite-code")}
                  onClick={() => { tapSound(); void regenerateInviteCode(); }}
                  aria-label="Get a new invite code"
                  title="Get a new code"
                >
                  <RotateCw size={13} aria-hidden="true" />
                </button>
              </div>
              <p className="invite-code-hint">Anyone who opens your link becomes your friend instantly.</p>
              <form className="invite-redeem-row" onSubmit={submitRedeem}>
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  placeholder="Have a code?"
                  value={redeemValue}
                  disabled={redeeming}
                  onChange={(event) => setRedeemValue(event.target.value)}
                  aria-label="Enter a friend's invite code"
                />
                <button type="submit" disabled={redeeming || !redeemValue.trim()}>Add</button>
              </form>
            </section>
          )}

          {gate === "guest" && (
            <div className="friends-empty friends-upsell">
              <UserPlus size={20} aria-hidden="true" />
              <strong>Friends need an account</strong>
              <p>
                A guest profile lives only in this browser, so a friendship would
                disappear with it. An account keeps your friends and your Gold.
              </p>
              {!tableSeats && <AccountButton />}
            </div>
          )}

          {gate === "signed-out" && (
            <div className="friends-empty friends-upsell">
              <UserPlus size={20} aria-hidden="true" />
              <strong>Sign in to see your friends</strong>
              <p>Your friends list travels with your account, not with this browser.</p>
              {!tableSeats && <AccountButton />}
            </div>
          )}

          {gate === "none" && loading && total === 0 && liveInvites.length === 0
            && headsUpInvites.length === 0 && atTable.length === 0 && overview.recentOpponents.length === 0 && (
            <p className="friends-loading" role="status">Loading your friends…</p>
          )}

          {gate === "none" && !loading && total === 0 && liveInvites.length === 0
            && headsUpInvites.length === 0 && atTable.length === 0 && overview.recentOpponents.length === 0 && !error && (
            <div className="friends-empty">
              <UserPlus size={20} aria-hidden="true" />
              <strong>No friends yet</strong>
              <p>Share your code above, or add people you meet at the table.</p>
            </div>
          )}

          {gate === "none" && atTable.length > 0 && (
            <section className="friends-section" aria-label="Players at this table">
              <h3>At this table</h3>
              {atTable.map((person) => (
                <div className="friend-row" key={person.profileId}>
                  <Avatar person={person} />
                  <div className="friend-identity">
                    <strong>{person.displayName}</strong>
                    <small>Seated with you now</small>
                  </div>
                  <div className="friend-actions">
                    <button
                      type="button"
                      className="friend-invite"
                      disabled={busy.has(person.profileId)}
                      onClick={() => { selectSound(); void addFriend(person.profileId); }}
                      aria-label={`Add ${person.displayName} as a friend`}
                    >
                      <UserPlus size={13} aria-hidden="true" />
                      Add friend
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {gate === "none" && overview.recentOpponents.length > 0 && (
            <section className="friends-section" aria-label="Recently played">
              <h3>Recently played</h3>
              {overview.recentOpponents.map((person) => (
                <RecentOpponentRow
                  key={person.profileId}
                  person={person}
                  busy={busy.has(person.profileId)}
                  onAdd={() => { selectSound(); void addFriend(person.profileId); }}
                />
              ))}
            </section>
          )}

          {liveInvites.length > 0 && (
            <section className="friends-section friends-invites" aria-label="Table invites">
              <h3>Invites · {liveInvites.length}</h3>
              {liveInvites.map((row) => (
                <div className="friend-row friend-row-invite" key={row.id}>
                  <Avatar person={row} />
                  <div className="friend-identity">
                    <strong>{row.displayName}</strong>
                    <small>
                      {row.smallBlind.toLocaleString()}/{row.bigBlind.toLocaleString()}
                      {" · "}
                      <span className="invite-countdown">{expiresIn(row.expiresAt, now)}</span>
                    </small>
                  </div>
                  <div className="friend-actions">
                    {onJoinedTable && (
                      <button
                        type="button"
                        className="friend-accept invite-join"
                        disabled={busy.has(row.id)}
                        onClick={() => { selectSound(); void answerInvite(row.id, "accept"); }}
                      >
                        <Spade size={13} aria-hidden="true" />
                        Join
                      </button>
                    )}
                    <button
                      type="button"
                      className="friend-decline"
                      disabled={busy.has(row.id)}
                      onClick={() => { selectSound(); void answerInvite(row.id, "decline"); }}
                      aria-label={`Decline ${row.displayName}'s invite`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {headsUpInvites.length > 0 && (
            <section className="friends-section friends-invites" aria-label="Heads-up challenges">
              <h3>Heads-Up · {headsUpInvites.length}</h3>
              {headsUpInvites.map((invite) => {
                const host = invite.players.find((p) => p.profileId === invite.hostId);
                return (
                  <div className="friend-row friend-row-invite" key={invite.id}>
                    <span className="duel-avatar" style={{ background: host?.accent ?? "var(--gold-light)" }} aria-hidden="true">
                      {host?.initials ?? "??"}
                    </span>
                    <div className="friend-identity">
                      <strong>{host?.displayName ?? "A friend"}</strong>
                      <small>{invite.stake.toLocaleString()} Gold · {TIER_CONFIG[invite.tier].label} · Heads-Up</small>
                    </div>
                    <div className="friend-actions">
                      <button
                        type="button"
                        className="friend-accept invite-join"
                        onClick={() => { selectSound(); navigateWithOrb(() => router.push("/games/heads-up")); }}
                      >
                        <Spade size={13} aria-hidden="true" />
                        Play
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {overview.incoming.length > 0 && (
            <section className="friends-section" aria-label="Friend requests">
              <h3>Requests · {overview.incoming.length}</h3>
              {overview.incoming.map((person) => (
                <div className="friend-row" key={person.id}>
                  <Avatar person={person} />
                  <div className="friend-identity">
                    <strong>{person.displayName}</strong>
                    <small>wants to be friends</small>
                  </div>
                  <div className="friend-actions">
                    <button
                      type="button"
                      className="friend-accept"
                      disabled={busy.has(person.id)}
                      onClick={() => { selectSound(); void respond(person.id, "accept"); }}
                      aria-label={`Accept ${person.displayName}`}
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      className="friend-decline"
                      disabled={busy.has(person.id)}
                      onClick={() => { selectSound(); void respond(person.id, "decline"); }}
                      aria-label={`Decline ${person.displayName}`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {overview.friends.length > 0 && (
            <section className="friends-section" aria-label="Friends">
              <h3>Friends · {overview.friends.length}</h3>
              {overview.friends.map((person) => (
                <div className="friend-row" key={person.profileId}>
                  <Avatar person={person} />
                  <div className="friend-identity">
                    <strong>
                      {person.displayName}
                      {person.duelRecord && <DuelRecordBadge record={person.duelRecord} />}
                    </strong>
                    <small>
                      Friends since {new Date(person.since).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </small>
                  </div>
                  <div className="friend-actions">
                    {inviteGameId && (
                      <button
                        type="button"
                        className="friend-invite"
                        disabled={busy.has(`invite:${person.profileId}`) || invited.has(person.profileId)}
                        onClick={() => { selectSound(); void invite(person.profileId); }}
                        aria-label={`Invite ${person.displayName} to your table`}
                      >
                        {invited.has(person.profileId)
                          ? <><Check size={13} aria-hidden="true" />Invited</>
                          : <><Send size={13} aria-hidden="true" />Invite</>}
                      </button>
                    )}
                    <select
                      className="friend-challenge"
                      value=""
                      disabled={busy.has(person.profileId)}
                      aria-label={`Challenge ${person.displayName} to a duel`}
                      onChange={(event) => {
                        const game = event.target.value;
                        if (!game) return;
                        selectSound();
                        const params = new URLSearchParams({
                          challenge: person.profileId,
                          name: person.displayName,
                          suggested: String(suggestedWager(person.duelRecord)),
                        });
                        navigateWithOrb(() => router.push(`/games/${game}?${params.toString()}`));
                      }}
                    >
                      <option value="" disabled>Challenge…</option>
                      {CHALLENGEABLE_DUELS.map((duel) => (
                        <option key={duel.id} value={duel.id}>{duel.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="friend-invite"
                      disabled={busy.has(person.profileId)}
                      aria-label={`Invite ${person.displayName} to heads-up poker`}
                      onClick={() => {
                        selectSound();
                        const params = new URLSearchParams({ invite: person.profileId, name: person.displayName });
                        navigateWithOrb(() => router.push(`/games/heads-up?${params.toString()}`));
                      }}
                    >
                      <Spade size={13} aria-hidden="true" />Heads-Up
                    </button>
                    <button
                      type="button"
                      className="friend-remove"
                      disabled={busy.has(person.profileId)}
                      onClick={() => { selectSound(); void unfriend(person.profileId); }}
                      aria-label={`Remove ${person.displayName}`}
                    >
                      <UserMinus size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {overview.outgoing.length > 0 && (
            <section className="friends-section" aria-label="Sent requests">
              <h3>Sent · {overview.outgoing.length}</h3>
              {overview.outgoing.map((person) => (
                <div className="friend-row friend-row-muted" key={person.id}>
                  <Avatar person={person} />
                  <div className="friend-identity">
                    <strong>{person.displayName}</strong>
                    <small>Waiting for a reply</small>
                  </div>
                  <div className="friend-actions">
                    <button
                      type="button"
                      className="friend-decline"
                      disabled={busy.has(person.id)}
                      onClick={() => { selectSound(); void respond(person.id, "cancel"); }}
                      aria-label={`Cancel request to ${person.displayName}`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="panel-footnote">Friends are kept to your account</div>
      </aside>
    </div>
  );
}
