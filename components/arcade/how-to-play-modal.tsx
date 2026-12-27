"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { tapSound } from "@/lib/audio/ui-sounds";
import { useModalDismiss } from "@/components/use-modal-dismiss";

export function HowToPlayModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);

  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal" role="dialog" aria-modal="true" aria-labelledby="htp-modal-title">
        <header className="profile-modal-header">
          <div>
            <span>HOW TO PLAY</span>
            <h2 id="htp-modal-title">{title}</h2>
          </div>
          <button ref={closeButtonRef} className="modal-close" onClick={() => { tapSound(); onClose(); }} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="htp-body">{children}</div>
      </section>
    </div>
  );
}
