"use client";

import { useModalDismiss } from "@/components/use-modal-dismiss";

/** Asked before Home drops the player back on the title screen. */
export function StackAcresLeaveFarm({ onStay, onLeave, saving = false }: { saving?: boolean; onStay: () => void; onLeave: () => void }) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onStay);
  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal" role="alertdialog" aria-modal="true" aria-labelledby="sa-leave-title">
        <header className="profile-modal-header">
          <h2 id="sa-leave-title">Leave the farm?</h2>
        </header>
        <div className="sa-leave-actions">
          <button ref={closeButtonRef} type="button" className="sa-cta" disabled={saving} onClick={onStay}>Stay on the farm</button>
          <button type="button" className="sa-cta" disabled={saving} onClick={onLeave}>{saving ? "Saving farm…" : "Go to the home screen"}</button>
        </div>
      </section>
    </div>
  );
}
