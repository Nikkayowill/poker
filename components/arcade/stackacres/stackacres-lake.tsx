import { useEffect, useRef } from "react";

// Coordinates belong to the illustration, so cropping the lake never moves
// the lantern light off its post or the sun's reflection onto the bank.
const WIDTH = 480;
const HEIGHT = 270;
const FIREFLIES = [[21, 176], [52, 182], [107, 144], [141, 187], [154, 172],
  [288, 247], [331, 226], [356, 205], [426, 165], [450, 177], [470, 190]];
const STARS = [[152, 37], [182, 13], [232, 23], [301, 9], [360, 31], [394, 19], [428, 29]];

// The Homestead pond duck in sunset light. Anchor it at the waterline,
// then reflect only broken rows so its wake cuts through the reflection.
const DUCK = [
  "          pppp",
  "         pcfffp",
  "         pffpcp",
  "         pcfffooo",
  "p         pcffoo",
  "pcppppppppccfp",
  " pffccccccsccp",
  " pcssssscscccp",
  "  pcssssccssp",
  "   ppssssspp",
  "     ppppp",
];
const FEATHERS: Record<string, string> = {
  p: "#492b54", c: "#ffdda7", f: "#fff7d6", o: "#ff922f", s: "#cd8f9d",
};

function paintDuck(ctx: CanvasRenderingContext2D, t: number) {
  const turn = t * Math.PI / 22;
  const x = Math.round(211 + 48 * Math.sin(turn));
  const y = Math.round(197 + 6 * Math.cos(turn) + 0.6 * Math.sin(4 * t));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.cos(turn) < 0 ? -1 : 1, 1);
  ctx.fillStyle = "#ffc8bd";
  for (let i = 0; i < 3; i++) {
    const age = (t * 1.4 + i) % 3;
    const distance = Math.round(6 + age * 6);
    ctx.globalAlpha = (1 - age / 3) * 0.7;
    ctx.fillRect(-distance, Math.round(age), 6, 1);
    ctx.fillRect(-distance, -Math.round(age), 4, 1);
  }
  DUCK.forEach((row, index) => {
    const dy = DUCK.length - index;
    const shift = Math.round(1.5 * Math.sin(dy * 2 + t * 3));
    for (let i = 0; i < row.length; i++) {
      if (row[i] === " ") continue;
      ctx.fillStyle = FEATHERS[row[i]];
      ctx.globalAlpha = 1;
      ctx.fillRect(i - 8, -dy, 1, 1);
      if ((dy + Math.floor(t * 3)) % 4 !== 0) {
        ctx.globalAlpha = 0.36 - dy * 0.023;
        ctx.fillRect(i - 8 + shift, dy, 1, 1);
      }
    }
  });
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "#ffcbac";
  ctx.fillRect(-6, 0, 13, 1);
  ctx.restore();
}

// A water lily in the lee of the dock. Its pads drift together, while
// the reflected petals break apart as the wavelets pass.
function paintLily(ctx: CanvasRenderingContext2D, t: number) {
  ctx.save();
  ctx.translate(161 + Math.round(2 * Math.sin(t * 0.6)), 225 + Math.round(0.7 * Math.cos(1.6 * t)));
  ctx.globalAlpha = 1;
  for (const [x, y, w] of [[-13, 0, 21], [6, 4, 13], [-16, 7, 10]]) {
    ctx.fillStyle = "#352958";
    ctx.fillRect(x, y, w, 3);
    ctx.fillRect(x + 3, y + 3, w - 6, 1);
    ctx.fillStyle = "#216069";
    ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = "#508577";
    ctx.fillRect(x + 2, y - 1, w - 4, 2);
    ctx.fillStyle = "#ffb46d";
    ctx.fillRect(x + w - 6, y - 1, 4, 1);
  }
  ctx.fillStyle = "#ac466b";
  ctx.fillRect(-6, -2, 8, 3);
  ctx.fillStyle = "#ff909f";
  ctx.fillRect(-8, -5, 11, 3);
  ctx.fillRect(-4, -7, 3, 4);
  ctx.fillStyle = "#ffe2bb";
  ctx.fillRect(-8, -6, 2, 2);
  ctx.fillRect(1, -6, 2, 2);
  ctx.fillRect(-4, -8, 2, 3);
  ctx.fillStyle = "#ffcd53";
  ctx.fillRect(-4, -4, 3, 2);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = "#ffaba8";
  ctx.fillRect(-6 + Math.round(2 * Math.sin(t * 2)), 5, 7, 1);
  ctx.fillRect(-4, 8, 3, 1);
  ctx.restore();
}

function paintLake(ctx: CanvasRenderingContext2D, t: number) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  function glow(x: number, y: number, radius: number, strength: number) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, "#ffef92");
    light.addColorStop(1, "transparent");
    ctx.fillStyle = light;
    ctx.globalAlpha = strength;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  glow(38, 151, 22, 0.36 + 0.1 * Math.sin(3 * t) + 0.06 * Math.sin(8 * t));
  FIREFLIES.forEach(([x, y], i) => {
    const phase = i * 17 + t * (0.7 + i * 0.04);
    const light = Math.max(0, Math.sin(phase * 1.6));
    if (!light) return;
    const dx = x + Math.round(7 * Math.sin(phase));
    const dy = y + Math.round(4 * Math.cos(phase * 1.5));
    glow(dx, dy, 6, light * 0.55);
    ctx.globalAlpha = light;
    ctx.fillStyle = "#fffba1";
    ctx.fillRect(dx, dy, 2, 2);
  });

  ctx.fillStyle = "#fff7d7";
  STARS.forEach(([x, y], i) => {
    ctx.globalAlpha = 0.55 + 0.45 * Math.cos(2 * t + i * 5);
    ctx.fillRect(x, y, 1, 1);
    if (ctx.globalAlpha > 0.95) {
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  });

  // Bright wave crests break and reform along the path of the setting sun.
  for (let i = 0; i < 32; i++) {
    const phase = t * (1.8 + (i % 4) * 0.32) + i * 7;
    const x = 295 + 20 * Math.sin(i * 2.8) + 4 * Math.cos(phase);
    const y = 162 + (i * 13) % 45;
    const crest = Math.max(0, Math.sin(phase));
    ctx.globalAlpha = crest * 0.85;
    ctx.fillRect(Math.round(x), y, 1 + Math.round(crest * 8), 1);
    if (crest > 0.96) ctx.fillRect(Math.round(x) + 4, y - 1, 1, 3);
  }

  // Short horizontal steps keep the rings on the same grid as the sprites.
  for (const [x, y, delay] of [[212, 222, 0], [182, 245, 3], [246, 176, 6]]) {
    const age = (t + delay) % 9;
    if (age >= 3) continue;
    ctx.fillStyle = "#ffc3bf";
    ctx.globalAlpha = 0.55 * (1 - age / 3);
    const radius = Math.round(3 + age * 8);
    for (let i = -radius; i <= radius; i++) {
      const dy = Math.round(Math.sqrt(radius * radius - i * i) / 5);
      ctx.fillRect(x + i, y + dy, 1, 1);
      if (dy > 0) ctx.fillRect(x + i, y - dy, 1, 1);
    }
  }
  paintDuck(ctx, t);
  paintLily(ctx, t);

  // Three swallows alternating wingbeats with glides above the ridge.
  const flight = ((t + 6) % 24) / 16;
  if (flight < 1) {
    ctx.globalAlpha = Math.min(0.9, flight * 12, (1 - flight) * 12);
    ctx.fillStyle = "#4a315b";
    for (const [offset, height] of [[0, 0], [-13, -5], [-22, 3]]) {
      const x = Math.round(150 + flight * 205) + offset;
      const y = Math.round(130 - 27 * Math.sin(flight * Math.PI) + 2 * Math.sin(t + offset)) + height;
      const wing = Math.round(Math.sin(8 * t + offset)) - 1;
      ctx.fillRect(x, y, 2, 1);
      for (const side of [-1, 1]) {
        ctx.fillRect(x + side * 2, y - 1, 2, 1);
        ctx.fillRect(x + side * 4, y + wing, 2, 1);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function StackAcresLake({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || paused) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    const draw = () => paintLake(ctx, performance.now() / 1000);
    const sync = () => {
      window.clearInterval(timer);
      if (document.hidden) return;
      if (motion.matches) {
        paintLake(ctx, 0);
        return;
      }
      draw();
      timer = window.setInterval(draw, 1000 / 12);
    };
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [paused]);

  return <canvas ref={canvas} className="sa-title-lake" width={WIDTH} height={HEIGHT} aria-hidden="true" />;
}
