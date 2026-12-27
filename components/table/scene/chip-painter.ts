import type { SceneProjection } from "@/lib/scene/scene-projection";
import type { RenderChip } from "@/lib/scene/chips/chip-scene";
import {
  chipMaterial,
  chipMetrics,
  chipVariance,
  clamp,
  css,
  FACE,
  hash01,
  INSERT_COUNT,
  NUMERAL_MIN_RADIUS_PX,
  ROSETTE_MIN_RADIUS_PX,
  rgba,
  shade,
  type ChipMaterial,
} from "@/lib/scene/chips/chip-spec";

interface Placement {
  x: number;
  y: number;
  rx: number;
  ry: number;
  wall: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  spin: number;
}

/** `up` is measured rather than assumed: under a pinhole camera world-vertical leans outward from the image centre. */
function place(
  projection: SceneProjection,
  chip: RenderChip,
  chipRadius: number,
): Placement {
  const base = chip.position;
  const anchor = projection.project(base);
  const probe = projection.project({ x: base.x, y: base.y + chipRadius, z: base.z });
  const riseX = (probe.x - anchor.x) / chipRadius;
  const riseY = (probe.y - anchor.y) / chipRadius;
  const riseLength = Math.hypot(riseX, riseY) || 1;
  const upX = riseX / riseLength;
  const upY = riseY / riseLength;

  const variance = chipVariance(chip.seed);
  const metrics = chipMetrics(
    projection.scaleAt(base),
    projection.groundSquash,
    chipRadius,
    variance.sizeScale,
  );

  const stackPx = (chip.stackIndex + 1) * metrics.pitchPx;

  return {
    x: anchor.x + upX * stackPx + chip.driftXPx + variance.slidePx,
    y: anchor.y + upY * stackPx + chip.driftYPx,
    rx: metrics.radiusPx,
    ry: metrics.faceRadiusPx,
    wall: metrics.wallPx,
    rotation: variance.tiltRad + chip.rollRad,
    scaleX: chip.scaleX,
    scaleY: chip.scaleY,
    spin: variance.spinRad,
  };
}

export function paintChip(
  ctx: CanvasRenderingContext2D,
  projection: SceneProjection,
  chip: RenderChip,
  chipRadius: number,
  materialOverride?: ChipMaterial,
): void {
  const opacity = clamp(chip.opacity, 0, 1);
  if (opacity <= 0.01) return;
  const spot = place(projection, chip, chipRadius);
  if (!Number.isFinite(spot.x) || !Number.isFinite(spot.y) || spot.rx <= 0) return;

  const material = materialOverride ?? chipMaterial(chip.denomination);
  const { rx, ry, wall } = spot;

  ctx.save();
  if (opacity < 1) ctx.globalAlpha = opacity;
  ctx.translate(spot.x, spot.y);
  if (spot.rotation !== 0) ctx.rotate(spot.rotation);
  if (spot.scaleX !== 1 || spot.scaleY !== 1) ctx.scale(spot.scaleX, spot.scaleY);

  paintWall(ctx, rx, ry, wall, material.body, material.spot, spot.spin);
  paintFace(ctx, rx, ry, material, spot.spin, chip.denomination, projection.groundSquash);

  ctx.restore();
}

export function paintWall(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  wall: number,
  body: number,
  spot: number,
  spin: number,
): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(-rx, wall);
  ctx.ellipse(0, wall, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();

  const barrel = ctx.createLinearGradient(-rx, 0, rx, 0);
  barrel.addColorStop(0, css(shade(body, -0.46)));
  barrel.addColorStop(0.32, css(shade(body, -0.1)));
  barrel.addColorStop(0.62, css(shade(body, -0.28)));
  barrel.addColorStop(1, css(shade(body, -0.5)));
  ctx.fillStyle = barrel;
  ctx.fill();

  const toCloth = ctx.createLinearGradient(0, wall * 0.35, 0, wall);
  toCloth.addColorStop(0, "rgba(0, 0, 0, 0)");
  toCloth.addColorStop(1, "rgba(0, 0, 0, 0.16)");
  ctx.fillStyle = toCloth;
  ctx.fill();

  if (wall >= 3.2 && rx >= 7) {
    ctx.fillStyle = css(shade(spot, -0.52));
    const step = (Math.PI * 2) / INSERT_COUNT;
    const half = step * 0.16;
    for (let index = 0; index < INSERT_COUNT; index += 1) {
      const a = index * step + spin;
      // Front-facing only, and not so close to the silhouette that the mark
      // collapses into the edge line.
      if (Math.sin(a) < 0.22) continue;
      const x0 = rx * Math.cos(a - half);
      const y0 = ry * Math.sin(a - half);
      const x1 = rx * Math.cos(a + half);
      const y1 = ry * Math.sin(a + half);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + wall);
      ctx.lineTo(x0, y0 + wall);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.beginPath();
  ctx.ellipse(0, wall, rx * 0.995, ry * 0.995, 0, 0, Math.PI);
  ctx.strokeStyle = "rgba(12, 9, 6, 0.32)";
  ctx.lineWidth = Math.max(0.7, rx * 0.07);
  ctx.stroke();
}

export function paintFace(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  material: { body: number; spot: number; inlay: number; ink: number },
  spin: number,
  denomination: number | null,
  squash: number,
): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  const dome = ctx.createRadialGradient(-rx * 0.3, -ry * 0.45, rx * 0.05, 0, 0, rx * 1.08);
  dome.addColorStop(0, css(shade(material.body, 0.2)));
  dome.addColorStop(0.5, css(material.body));
  dome.addColorStop(1, css(shade(material.body, -0.22)));
  ctx.fillStyle = dome;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * FACE.insertOuter, ry * FACE.insertOuter, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 0, rx * FACE.insertInner, ry * FACE.insertInner, 0, 0, Math.PI * 2);
  ctx.clip("evenodd");
  ctx.fillStyle = css(material.spot);
  const step = (Math.PI * 2) / INSERT_COUNT;
  const half = step * 0.21;
  for (let index = 0; index < INSERT_COUNT; index += 1) {
    const a = index * step + spin;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.ellipse(0, 0, rx, ry, 0, a - half, a + half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  paintGrain(ctx, rx, ry);

  ctx.beginPath();
  ctx.ellipse(0, 0, rx * FACE.bevel, ry * FACE.bevel, 0, Math.PI, Math.PI * 2);
  ctx.strokeStyle = rgba(shade(material.body, 0.55), rx > 11 ? 0.5 : 0.34);
  ctx.lineWidth = Math.max(0.6, rx * 0.05);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, rx * FACE.groove, ry * FACE.groove, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(10, 8, 4, 0.42)";
  ctx.lineWidth = Math.max(0.5, rx * 0.04);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, rx * FACE.inlay, ry * FACE.inlay, 0, 0, Math.PI * 2);
  const inlay = ctx.createRadialGradient(-rx * 0.16, -ry * 0.22, rx * 0.03, 0, 0, rx * FACE.inlay);
  inlay.addColorStop(0, css(shade(material.inlay, 0.14)));
  inlay.addColorStop(1, css(shade(material.inlay, -0.12)));
  ctx.fillStyle = inlay;
  ctx.fill();

  if (rx >= ROSETTE_MIN_RADIUS_PX) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * FACE.inlay, ry * FACE.inlay, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.shadowColor = "rgba(8, 6, 3, 0.5)";
    ctx.shadowBlur = rx * 0.2;
    ctx.shadowOffsetY = rx * 0.07;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = rx * 0.13;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * (FACE.inlay + 0.08), ry * (FACE.inlay + 0.08), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  paintRosette(ctx, rx, material.ink, squash);

  // The denomination, only at sizes where type is type rather than a smudge,
  // and only when there is one to print.
  if (denomination !== null && rx >= NUMERAL_MIN_RADIUS_PX) {
    const label = String(denomination);
    ctx.save();
    ctx.scale(1, Math.max(0.15, squash));
    const size = rx * (label.length > 2 ? 0.42 : 0.56);
    ctx.font = `700 ${size.toFixed(1)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = rgba(material.ink, 0.88);
    ctx.fillText(label, 0, size * 0.06);
    ctx.restore();
  }
}

function paintRosette(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ink: number,
  squash: number,
): void {
  if (rx < ROSETTE_MIN_RADIUS_PX) return;
  ctx.save();
  ctx.scale(1, Math.max(0.15, squash));

  ctx.strokeStyle = rgba(ink, 0.3);
  ctx.lineWidth = Math.max(0.5, rx * 0.02);
  ctx.beginPath();
  ctx.arc(0, 0, rx * FACE.rosetteOuter, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rx * FACE.rosetteInner, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = rgba(ink, 0.4);
  ctx.beginPath();
  starPath(ctx, rx * FACE.rosetteInner * 0.82, rx * FACE.rosetteInner * 0.34);
  ctx.fill();

  ctx.restore();
}

const STAR_POINTS = 5;

function starPath(
  ctx: CanvasRenderingContext2D,
  outerRadius: number,
  innerRadius: number,
): void {
  const step = Math.PI / STAR_POINTS;
  for (let index = 0; index < STAR_POINTS * 2; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = index * step - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

let grainPattern: CanvasPattern | null = null;
let grainFailed = false;

function ensureGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPattern || grainFailed) return grainPattern;
  const size = 64;
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const tileCtx = tile.getContext("2d");
  if (!tileCtx) {
    grainFailed = true;
    return null;
  }
  const image = tileCtx.createImageData(size, size);
  for (let index = 0; index < size * size; index += 1) {
    const noise = hash01(index, 17);
    const offset = index * 4;
    const value = Math.round(110 + noise * 70);
    image.data[offset] = value;
    image.data[offset + 1] = value;
    image.data[offset + 2] = value;
    image.data[offset + 3] = 255;
  }
  tileCtx.putImageData(image, 0, 0);
  grainPattern = ctx.createPattern(tile, "repeat");
  if (!grainPattern) grainFailed = true;
  return grainPattern;
}

function paintGrain(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
  if (rx < 8) return;
  const pattern = ensureGrain(ctx);
  if (!pattern) return;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha *= 0.14;
  ctx.fillStyle = pattern;
  ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
  ctx.restore();
}
