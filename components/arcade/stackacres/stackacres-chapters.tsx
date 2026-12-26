"use client";

import { rayPortrait } from "@/lib/stackacres/ray-portrait";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { Chapter } from "@/lib/stackacres/chapters";
import type { MachineKind } from "@/lib/stackacres/machines";
import { seedsOpenedBy } from "@/lib/stackacres/seed-unlocks";

/** Celebrate the achievement without assigning the player another one. */
export function StackAcresChapterCard({ chapter, built, onClose }: {
  chapter: Chapter;
  built: ReadonlySet<MachineKind>;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const opened = seedsOpenedBy(chapter.steps, built);
  return (
    <div className="profile-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal" role="dialog" aria-modal="true" aria-labelledby="sa-chapter-title">
        <header className="profile-modal-header">
          <div>
            <span>Milestone earned</span>
            <h2 id="sa-chapter-title">{chapter.title}</h2>
          </div>
          <button ref={closeButtonRef} className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="htp-body">
          <img src={rayPortrait("happy")} alt="" className="sa-ray-welcome-portrait" />
          <p>&ldquo;{chapter.doneLine}&rdquo;</p>
          {opened && <p className="sa-chapter-opened">{opened}.</p>}
          <button type="button" className="sa-cta" onClick={onClose}>
            Thanks, Ray
          </button>
        </div>
      </section>
    </div>
  );
}
