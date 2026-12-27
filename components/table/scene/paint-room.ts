import {
  FELT_TOP_Y,
  FLOOR_Y,
  RAIL_LIP_HEIGHT,
  SLAB_BOTTOM_Y,
  feltOutline,
  pedestalOutline,
  project,
  tableOutline,
  type Camera,
} from "@/lib/scene/table-anchors";

interface PlanPoint {
  x: number;
  z: number;
}

interface ScreenBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function tracePlan(ctx: CanvasRenderingContext2D, camera: Camera, plan: PlanPoint[], y: number): void {
  ctx.beginPath();
  plan.forEach((point, index) => {
    const screen = project(camera, { x: point.x, y, z: point.z });
    if (index === 0) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  });
  ctx.closePath();
}

function traceSideWall(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  plan: PlanPoint[],
  topY: number,
  bottomY: number,
): void {
  ctx.beginPath();
  plan.forEach((point, index) => {
    const screen = project(camera, { x: point.x, y: topY, z: point.z });
    if (index === 0) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  });
  for (let i = plan.length - 1; i >= 0; i -= 1) {
    const screen = project(camera, { x: plan[i].x, y: bottomY, z: plan[i].z });
    ctx.lineTo(screen.x, screen.y);
  }
  ctx.closePath();
}

function screenBounds(camera: Camera, plan: PlanPoint[], y: number): ScreenBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of plan) {
    const screen = project(camera, { x: point.x, y, z: point.z });
    minX = Math.min(minX, screen.x);
    maxX = Math.max(maxX, screen.x);
    minY = Math.min(minY, screen.y);
    maxY = Math.max(maxY, screen.y);
  }
  return { minX, maxX, minY, maxY };
}

export interface RoomFrame {
  width: number;
  height: number;
}

function paintFloor(ctx: CanvasRenderingContext2D, frame: RoomFrame): void {
  ctx.clearRect(0, 0, frame.width, frame.height);
}

function paintContactShadow(ctx: CanvasRenderingContext2D, camera: Camera): void {
  const plan = tableOutline().map((point) => ({ x: point.x * 0.72, z: point.z * 0.72 }));
  const bounds = screenBounds(camera, plan, FLOOR_Y);
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  if (!(width > 0)) return;
  ctx.save();
  ctx.translate((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2);
  ctx.scale(1, Math.max(0.0001, height / width));
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, width / 2);
  shadow.addColorStop(0, "rgba(0, 0, 0, 0.55)");
  shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, 0, width / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintTable(ctx: CanvasRenderingContext2D, camera: Camera): void {
  const outer = tableOutline();

  traceSideWall(ctx, camera, pedestalOutline(), SLAB_BOTTOM_Y, FLOOR_Y);
  ctx.fillStyle = "#0d0e12";
  ctx.fill();

  traceSideWall(ctx, camera, outer, FELT_TOP_Y + RAIL_LIP_HEIGHT, SLAB_BOTTOM_Y);
  const wallBounds = screenBounds(camera, outer, SLAB_BOTTOM_Y);
  const wall = ctx.createLinearGradient(0, wallBounds.minY, 0, wallBounds.maxY);
  wall.addColorStop(0, "#26262b");
  wall.addColorStop(0.35, "#131317");
  wall.addColorStop(1, "#08080a");
  ctx.fillStyle = wall;
  ctx.fill();

  tracePlan(ctx, camera, outer, FELT_TOP_Y + RAIL_LIP_HEIGHT);
  const railBounds = screenBounds(camera, outer, FELT_TOP_Y + RAIL_LIP_HEIGHT);
  const rail = ctx.createLinearGradient(0, railBounds.minY, 0, railBounds.maxY);
  rail.addColorStop(0, "#1c1c21");
  rail.addColorStop(0.5, "#2a2a30");
  rail.addColorStop(1, "#141417");
  ctx.fillStyle = rail;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
  ctx.stroke();

  const felt = feltOutline();
  tracePlan(ctx, camera, felt, FELT_TOP_Y);
  const feltBounds = screenBounds(camera, felt, FELT_TOP_Y);
  const cloth = ctx.createLinearGradient(0, feltBounds.minY, 0, feltBounds.maxY);
  cloth.addColorStop(0, "#14603a");
  cloth.addColorStop(0.45, "#1d7a49");
  cloth.addColorStop(1, "#0d4529");
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.stroke();
}

/** Clears to transparent so the DOM's room photograph shows through. */
export function paintRoom(ctx: CanvasRenderingContext2D, camera: Camera, frame: RoomFrame): void {
  paintFloor(ctx, frame);
  paintContactShadow(ctx, camera);
  paintTable(ctx, camera);
}
