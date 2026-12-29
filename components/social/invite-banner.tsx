"use client";

import { Spade, X } from "lucide-react";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { tierForBlinds, TIER_CONFIG } from "@/lib/game/tiers";
import { useTableInvites, type JoinedTable } from "./use-table-invites";

/** The newest open table invite, shown over the lobby. The rest wait in the Friends panel. */
export function InviteBanner({ onJoined, hidden }: { onJoined: (table: JoinedTable) => void; hidden: boolean }) {
  const { invites, answering, error, dismissError, answer } = useTableInvites(onJoined);
  const invite = invites[0];
  if (hidden || (!invite && !error)) return null;
  const tier = invite ? tierForBlinds(invite.smallBlind, invite.bigBlind) : null;

  return (
    <div className="invite-banner" role="status">
      {invite ? (
        <>
          <p>
            <strong>{invite.displayName} invited you to a table</strong>
            <small>
              Blinds {invite.smallBlind.toLocaleString()}/{invite.bigBlind.toLocaleString()}
              {tier && ` · ${TIER_CONFIG[tier].minBuyIn.toLocaleString()} Gold to sit down`}
              {invites.length > 1 && ` · ${invites.length - 1} more in Friends`}
            </small>
          </p>
          <div className="friend-actions">
            <button
              type="button"
              className="friend-accept invite-join"
              disabled={answering !== null}
              onClick={() => { selectSound(); void answer(invite.id, "accept"); }}
            >
              <Spade size={13} aria-hidden="true" />
              Join
            </button>
            <button
              type="button"
              className="friend-decline"
              disabled={answering !== null}
              onClick={() => { tapSound(); void answer(invite.id, "decline"); }}
              aria-label={`Decline ${invite.displayName}'s invite`}
            >
              <X size={14} />
            </button>
          </div>
        </>
      ) : (
        <>
          <p><strong>{error}</strong></p>
          <div className="friend-actions">
            <button type="button" className="friend-decline" onClick={() => { tapSound(); dismissError(); }} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
