"use client";

import { selectSound, tapSound } from "@/lib/audio/ui-sounds";
import { useModalDismiss } from "@/components/use-modal-dismiss";

export function LeaveGameConfirmModal({
  body,
  onConfirm,
  onCancel,
  confirmLabel = "Leave anyway",
  cancelLabel = "Stay",
}: {
  body: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onCancel);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section
        className="profile-modal leave-confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-game-confirm-title"
        aria-describedby="leave-game-confirm-body"
      >
        <h2 id="leave-game-confirm-title">Leave now?</h2>
        <p id="leave-game-confirm-body">{body}</p>
        <div className="room-created-actions">
          <button
            ref={closeButtonRef}
            type="button"
            className="secondary-action"
            onClick={() => { tapSound(); onCancel(); }}
          >
            {cancelLabel}
          </button>
          <button type="button" className="primary-action" onClick={() => { selectSound(); onConfirm(); }}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
