"use client";

import { useEffect, useRef, useState } from "react";
import { coinSprites, drawCoin, type CoinSprites } from "@/lib/loading/coin-sprites";
import {
  coinFrameAt,
  coinsLanded,
  makeCoinRing,
  RING_ENTER_MS,
  RING_HOLD_MS,
  WIN_COINS_MS,
  type CoinRing,
} from "@/lib/celebration/win-coins";

const RING_CENTRE_Y_SHARE = 0.28;
const BASE_RING_RADIUS = 28;
const MAX_RING_RADIUS = 44;
const MAX_DPR = 1.5;

let cachedArt: CoinSprites | null = null;

function art(): CoinSprites {
  if (!cachedArt) cachedArt = coinSprites();
  return cachedArt;
}

export function WinCelebration({ active, amount }: { active: boolean; amount: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(() => {
    if (!active) return false;
    return !(
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  });

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setPlaying(false), WIN_COINS_MS);
    return () => window.clearTimeout(timer);
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const coinArt = art();
    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const centre = { x: width / 2, y: height * RING_CENTRE_Y_SHARE };
    const targetEl = document.querySelector<HTMLElement>('[data-win-target="gold-badge"]');
    const liveTarget = () => {
      const rect = targetEl?.getBoundingClientRect();
      return rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : { x: width - 46, y: 34 };
    };

    const ringRadius = Math.min(MAX_RING_RADIUS, BASE_RING_RADIUS + Math.log10(Math.max(1, amount)) * 4);
    const coinRadius = ringRadius * 0.55;
    const ring: CoinRing = makeCoinRing(centre, ringRadius, liveTarget());

    const started = performance.now();
    let frame = 0;
    let landed = 0;
    const order = Array.from({ length: ring.order.length }, (_, i) => i);
    const depths = new Array<number>(ring.order.length).fill(0);

    const draw = (now: number) => {
      const ms = now - started;
      const target = liveTarget();
      ctx.clearRect(0, 0, width, height);

      if (ms < RING_ENTER_MS + RING_HOLD_MS) {
        const k = Math.min(1, ms / RING_ENTER_MS);
        const glowSize = ringRadius * 4.2;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.5 * k;
        ctx.drawImage(coinArt.goldGlow, centre.x - glowSize / 2, centre.y - glowSize / 2, glowSize, glowSize);
        ctx.globalAlpha = 1;
      }

      const frames = order.map((i) => coinFrameAt(ring, i, ms, target));
      frames.forEach((f, i) => { depths[i] = f.depth; });
      order.sort((a, b) => depths[a] - depths[b]);

      ctx.globalCompositeOperation = "source-over";
      for (const i of order) {
        const f = frames[i];
        if (f.alpha <= 0.01 || f.scale <= 0.01) continue;
        const r = coinRadius * f.scale;
        const shade = f.alpha * (0.6 + 0.4 * (f.depth + 1) / 2);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = shade * 0.45;
        ctx.drawImage(coinArt.goldGlow, f.x - r * 1.8, f.y - r * 1.8, r * 3.6, r * 3.6);
        ctx.globalCompositeOperation = "source-over";
        drawCoin(ctx, coinArt, f.x, f.y, r, f.angle, shade);
      }
      ctx.globalAlpha = 1;

      const nowLanded = coinsLanded(ring, ms);
      if (nowLanded > landed) {
        landed = nowLanded;
        targetEl?.classList.remove("gold-badge-won");
        void targetEl?.offsetWidth;
        targetEl?.classList.add("gold-badge-won");
        window.setTimeout(() => targetEl?.classList.remove("gold-badge-won"), 500);
      }
      if (ms < WIN_COINS_MS) frame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [playing, amount]);

  if (!playing) return null;

  return (
    <div className="win-celebration" aria-hidden="true">
      <canvas ref={canvasRef} className="win-celebration-canvas" />
    </div>
  );
}
