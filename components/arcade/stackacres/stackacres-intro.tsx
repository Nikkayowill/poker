"use client";

import { useEffect, useRef, useState } from "react";
import { INTRO_ASSETS } from "@/lib/stackacres/intro";
import type { FarmerLook } from "@/lib/stackacres/wardrobe/types";
import { bakeLookImage } from "./wardrobe-bake";
import { drawArrival } from "./arrival-film";

async function picture(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

interface IntroProps {
  look: FarmerLook | null;
  muted: boolean;
  onDone: () => void;
}

export function StackAcresIntro({ look, muted, onDone }: IntroProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const modal = dialog.current!;
    const track = audio.current!;
    const context = canvas.current!.getContext("2d");
    modal.showModal();
    let active = true;
    let frame = 0;
    async function start() {
      if (!context) throw new Error("Canvas unavailable");
      const [valley, coach, farmer, ray] = await Promise.all([
        picture(INTRO_ASSETS.valley),
        picture(INTRO_ASSETS.coach),
        look ? bakeLookImage(look) : picture(INTRO_ASSETS.farmer),
        picture(INTRO_ASSETS.ray),
      ]);
      if (!active) return;
      const cast = { valley, coach, farmer, ray };
      let last = -1;
      const paint = () => {
        const tick = Math.floor(track.currentTime * 24);
        if (last !== tick) drawArrival(context, cast, tick / 24);
        last = tick;
        if (active) frame = requestAnimationFrame(paint);
      };
      paint();
      // Mobile browsers may require a fresh gesture after the wardrobe save.
      await track.play().catch(() => {
        if (active) setNeedsTap(true);
      });
    }
    void start().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      track.pause();
      modal.close();
    };
  }, [look]);

  useEffect(() => {
    if (failed) onDone();
  }, [failed, onDone]);

  return (
    <dialog ref={dialog} className="sa-intro" aria-label="Homecoming" onCancel={onDone}
      onKeyDown={(event) => event.stopPropagation()}>
      <canvas ref={canvas} width={1280} height={720} className="sa-intro-image" role="img"
        aria-label="Your farmer steps off the bus. Granddaddy Ray says, ‘Welcome home, kiddo.’ Together you look up the hill at the farm." />
      <audio ref={audio} muted={muted} src={INTRO_ASSETS.sound} onEnded={onDone} onError={onDone} />
      {needsTap && (
        <button type="button" className="sa-intro-play" onClick={() => {
          setNeedsTap(false);
          void audio.current?.play().catch(onDone);
        }}>Play intro</button>
      )}
      <button type="button" className="sa-intro-skip" onClick={onDone}>Skip</button>
    </dialog>
  );
}
