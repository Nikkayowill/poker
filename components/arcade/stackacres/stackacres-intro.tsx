"use client";

import type { StackAcresWorldApi } from "./world-contract";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ARRIVAL_FPS, arrivalLine, homesteadShot } from "@/lib/stackacres/arrival-timing";
import { versionedArt } from "@/lib/stackacres-td/art-version";
import { INTRO_ASSETS } from "@/lib/stackacres/intro";
import type { FarmerLook } from "@/lib/stackacres/wardrobe/types";
import { bakeLookImage } from "./wardrobe-bake";
import { drawArrival } from "./arrival-film";
import { StackAcresSpeech } from "./stackacres-speech";

async function picture(src: string) {
  const image = new Image();
  image.src = versionedArt(src);
  await image.decode();
  return image;
}

interface IntroProps {
  world: RefObject<StackAcresWorldApi | null>;
  look: FarmerLook | null;
  muted: boolean;
  onDone: () => void;
}

export function StackAcresIntro({ world, look, muted, onDone }: IntroProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [failed, setFailed] = useState(false);
  const [line, setLine] = useState<string | null>(null);

  useLayoutEffect(() => {
    const farm = world.current;
    const modal = dialog.current!;
    const track = audio.current!;
    const context = canvas.current!.getContext("2d");
    if (context) {
      context.fillStyle = "#000";
      context.fillRect(0, 0, 640, 360);
    }
    modal.showModal();
    let active = true;
    let frame = 0;
    async function start() {
      if (!context) throw new Error("Canvas unavailable");
      const [farmer, ray, title] = await Promise.all([
        look ? bakeLookImage(look) : picture(INTRO_ASSETS.farmer),
        picture(INTRO_ASSETS.ray),
        picture(INTRO_ASSETS.title),
      ]);
      if (!active) return;
      const cast = { farmer, ray, title };
      let last = -1;
      const paint = () => {
        const tick = Math.floor(track.currentTime * ARRIVAL_FPS);
        if (last !== tick) {
          farm?.setHomecoming(homesteadShot(tick / ARRIVAL_FPS));
          drawArrival(context, cast, tick);
          setLine(arrivalLine(tick));
        }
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
      farm?.setHomecoming(null);
      modal.close();
    };
  }, [look, world]);

  useEffect(() => {
    if (failed) onDone();
  }, [failed, onDone]);

  return (
    <dialog ref={dialog} className="sa-intro" aria-label="Homecoming" onCancel={onDone}
      onKeyDown={(event) => event.stopPropagation()}>
      <canvas ref={canvas} width={640} height={360} className="sa-intro-image" role="img"
        aria-label="Your farmer steps off the bus. Ray is waiting by the well and thanks you for volunteering. Together you turn toward the farmhouse." />
      <audio ref={audio} muted={muted} src={INTRO_ASSETS.sound} onEnded={onDone} onError={onDone} />
      {line && <StackAcresSpeech className="sa-intro-speech" who="ray" name="Ray" line={line} />}
      {needsTap && (
        <button type="button" className="sa-intro-play" onClick={() => {
          setNeedsTap(false);
          void audio.current?.play().catch(onDone);
        }}>Play intro</button>
      )}
      <div className="sa-intro-actions">
        <button type="button" onClick={() => {
          if (audio.current) audio.current.currentTime = 0;
        }} disabled={needsTap}>Restart</button>
        <button type="button" onClick={onDone}>Skip</button>
      </div>
    </dialog>
  );
}
