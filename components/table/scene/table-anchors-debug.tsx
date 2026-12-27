"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEALER_ANGLE_DEG,
  FELT_TOP_Y,
  FLOOR_Y,
  HERO_SLOT,
  SEAT_COUNT,
  dealerAnchor,
  dealerHead,
  debugMarkers,
  fitCamera,
  project,
  seatAnchor,
  seatAngleDeg,
  seatHead,
  seatShoulderRoom,
  seatTrayAnchor,
  tableOutline,
  type Camera,
  type Frame,
  type Vec3,
} from "@/lib/scene/table-anchors";
import { paintContactShadow, paintTable, screenBounds } from "./paint-room";
import { MAX_PIXEL_RATIO } from "@/lib/scene/scene-config";
import { DESKTOP_BREAKPOINT_PX, pickSeatArt, seatArtCharacter, seatArtSlotFor } from "@/lib/scene/seat-art";

const MARKER_COLOR = {
  seat: "#6fd6ff",
  dealer: "#ff6f6f",
  felt: "#e8c766",
  button: "#ffffff",
} as const;

function drawFloor(ctx: CanvasRenderingContext2D, camera: Camera, frame: Frame) {
  ctx.fillStyle = "#0a0b10";
  ctx.fillRect(0, 0, frame.width, frame.height);

  const table = screenBounds(camera, tableOutline(), FLOOR_Y);
  const centreX = (table.minX + table.maxX) / 2;
  const centreY = (table.minY + table.maxY) / 2;
  const radius = (table.maxX - table.minX) * 0.95;
  const pool = ctx.createRadialGradient(centreX, centreY, radius * 0.1, centreX, centreY, radius);
  pool.addColorStop(0, "#232634");
  pool.addColorStop(0.55, "#171a24");
  pool.addColorStop(1, "#0a0b10");
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, frame.width, frame.height);
}

/** How much of its available elbow room a placeholder figure takes up.
 * Under 1 so neighbours never touch; real art should leave a gap too. */
const FIGURE_WIDTH_RATIO = 0.72;

function drawSeatedMarker(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  floor: Vec3,
  head: Vec3,
  shoulderMetres: number,
  color: string,
  label: string,
) {
  const crown = project(camera, head);
  if (crown.depth <= 0) return;

  const left = project(camera, { x: floor.x - shoulderMetres / 2, y: head.y, z: floor.z });
  const right = project(camera, { x: floor.x + shoulderMetres / 2, y: head.y, z: floor.z });
  const shoulders = Math.abs(right.x - left.x);
  const headRadius = shoulders * 0.36;
  const headCentreY = crown.y + headRadius;
  const neckY = headCentreY + headRadius * 0.72;

  const chest = project(camera, { ...floor, y: FELT_TOP_Y - 0.06 });

  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.lineWidth = 2;

  const bodyHeight = Math.max(2, chest.y - neckY);
  ctx.beginPath();
  ctx.roundRect(
    crown.x - shoulders / 2,
    neckY,
    shoulders,
    bodyHeight,
    [Math.min(shoulders / 2, bodyHeight / 2), Math.min(shoulders / 2, bodyHeight / 2), 0, 0],
  );
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(crown.x, headCentreY, headRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.font = "600 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.strokeText(label, crown.x, crown.y - 7);
  ctx.fillStyle = "#f2f4f6";
  ctx.fillText(label, crown.x, crown.y - 7);
}

function drawFeltMarker(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  position: Vec3,
  color: string,
  label: string,
) {
  const screen = project(camera, position);
  if (screen.depth <= 0) return;
  ctx.beginPath();
  ctx.arc(screen.x, screen.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#000";
  ctx.stroke();

  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.8)";
  ctx.strokeText(label, screen.x, screen.y - 12);
  ctx.fillStyle = "#f2f4f6";
  ctx.fillText(label, screen.x, screen.y - 12);
}

function drawHudLine(ctx: CanvasRenderingContext2D, frame: Frame) {
  const hud = frame.hudFraction ?? 0;
  if (hud <= 0) return;
  const y = frame.height * (1 - hud);
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(frame.width, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillText("your HUD sits below this line", 12, y + 16);
  ctx.restore();
}

const seatArtImages = new Map<string, { image: HTMLImageElement; listeners: Set<() => void> }>();

function loadSeatArt(src: string, onReady: () => void): HTMLImageElement | null {
  const existing = seatArtImages.get(src);
  const entry = existing ?? { image: new Image(), listeners: new Set<() => void>() };
  if (!existing) {
    seatArtImages.set(src, entry);
    entry.image.onload = () => {
      for (const listener of entry.listeners) listener();
    };
    entry.image.src = src;
  }
  if (entry.image.complete) return entry.image;
  entry.listeners.add(onReady);
  return null;
}

function drawSeatArt(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  image: HTMLImageElement,
  head: Vec3,
  hands: Vec3,
  aspect: number,
  mirror: boolean,
  slot: { scale: number; crown: number; offsetX: number; offsetY: number },
): boolean {
  const crown = project(camera, head);
  const grip = project(camera, hands);
  if (crown.depth <= 0 || grip.depth <= 0) return false;
  const fit = grip.y - crown.y;
  if (fit <= 0) return false;
  const height = (fit / (1 - slot.crown)) * slot.scale;
  const width = height * aspect;
  const bottom = grip.y + slot.offsetY;
  const top = bottom - height;
  const boxLeft = crown.x - width / 2;

  ctx.save();
  if (mirror) {
    ctx.translate(crown.x, 0);
    ctx.scale(-1, 1);
    ctx.translate(-crown.x, 0);
  }
  ctx.drawImage(image, boxLeft + (mirror ? -slot.offsetX : slot.offsetX), top, width, height);
  ctx.restore();
  return true;
}

interface TableAnchorsDebugProps {
  frame: Frame;
  label?: string;
  seatArt?: string;
}

export function TableAnchorsDebug({ frame, label, seatArt }: TableAnchorsDebugProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [artVersion, setArtVersion] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = frame.width * dpr;
    canvas.height = frame.height * dpr;
    canvas.style.width = `${frame.width}px`;
    canvas.style.height = `${frame.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const camera = fitCamera(frame);

    drawFloor(ctx, camera, frame);
    paintContactShadow(ctx, camera);

    const character = seatArt ? seatArtCharacter(seatArt) : null;

    const seated = [];
    for (let slot = 0; slot < SEAT_COUNT; slot += 1) {
      if (slot === HERO_SLOT) continue;
      seated.push({
        slot,
        floor: seatAnchor(slot),
        head: seatHead(slot),
        shoulders: seatShoulderRoom(slot) * FIGURE_WIDTH_RATIO,
        color: MARKER_COLOR.seat,
        label: `seat${slot}`,
      });
    }
    seated.push({
      slot: null,
      floor: dealerAnchor(),
      head: dealerHead(),
      shoulders: seatShoulderRoom(3) * FIGURE_WIDTH_RATIO,
      color: MARKER_COLOR.dealer,
      label: "DEALER",
    });
    seated.sort((a, b) => a.floor.z - b.floor.z);

    const isDesktop = frame.width >= DESKTOP_BREAKPOINT_PX;

    const plans = seated.map((person) => {
      if (character && person.slot !== null) {
        const offset = seatAngleDeg(person.slot) - DEALER_ANGLE_DEG;
        const pick = pickSeatArt(character, offset);
        const image = loadSeatArt(pick.src, () => setArtVersion((v) => v + 1));
        if (image) return { person, slot: person.slot, art: { image, pick } };
      }
      return { person, slot: person.slot, art: null };
    });

    for (const { person, art } of plans) {
      if (!art) drawSeatedMarker(ctx, camera, person.floor, person.head, person.shoulders, person.color, person.label);
    }

    paintTable(ctx, camera);

    for (const { person, slot, art } of plans) {
      if (art && slot !== null) {
        drawSeatArt(
          ctx, camera, art.image, person.head, seatTrayAnchor(slot), art.pick.aspect, art.pick.mirror,
          seatArtSlotFor(slot, isDesktop),
        );
      }
    }

    for (const marker of debugMarkers()) {
      if (marker.kind === "seat" || marker.kind === "dealer") continue;
      drawFeltMarker(ctx, camera, marker.position, MARKER_COLOR[marker.kind], marker.label);
    }

    drawHudLine(ctx, frame);
  }, [frame, seatArt, artVersion]);

  return (
    <div style={{ display: "inline-block" }}>
      {label ? (
        <div style={{ color: "#cfcfcf", font: "13px system-ui, sans-serif", marginBottom: 6 }}>{label}</div>
      ) : null}
      <canvas ref={canvasRef} style={{ borderRadius: 8, boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }} />
    </div>
  );
}
