"use client";

import { useEffect, useRef, useState } from "react";
import { INTRO_MOVIE } from "@/lib/stackacres/intro";

export function StackAcresIntro({ muted, onDone }: { muted: boolean; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [needsTap, setNeedsTap] = useState(false);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    // The save request and title fade can outlast the browser's user gesture.
    const film = video.current!;
    let active = true;
    void film.play().catch(() => {
      if (active) setNeedsTap(true);
    });
    return () => {
      active = false;
      modal.close();
    };
  }, []);

  return (
    <dialog ref={dialog} className="sa-intro" aria-label="First Light" onCancel={onDone}
      onKeyDown={(event) => event.stopPropagation()}>
      <video ref={video} className="sa-intro-image" playsInline muted={muted}
        src={INTRO_MOVIE} onEnded={onDone} onError={onDone}
        aria-label="A leaf drifts past the farm and lands beside a pouch of carrot seeds. Instrumental music and morning birds." />
      {needsTap && (
        <button type="button" className="sa-intro-play" onClick={() => {
          setNeedsTap(false);
          void video.current?.play().catch(onDone);
        }}>Play intro</button>
      )}
      <button type="button" className="sa-intro-skip" onClick={onDone}>Skip</button>
    </dialog>
  );
}
