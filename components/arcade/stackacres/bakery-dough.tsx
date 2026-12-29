"use client";

import { useRef, useState } from "react";
import { doughWork, DOUGH_RADIUS, type DoughPoint } from "@/lib/stackacres/bakery-hands";
import type { DishId } from "@/lib/stackacres/restaurant-menu";
import { kitchenPrepSound } from "@/lib/audio/stackacres-sfx";
import styles from "./bakery-game.module.css";

/** Pointer paths and keyboard presses produce the same bounded coordinate report. */
export function BakeryDough({ dish, onDone }: { dish: DishId; onDone: (points: DoughPoint[]) => void }) {
  const work = doughWork(dish);
  const [points, setPoints] = useState<DoughPoint[]>([]);
  const held = useRef(false);
  const last = useRef<DoughPoint | null>(null);
  const recorded = useRef<DoughPoint[]>([]);
  const complete = points.length === work.points.length;
  function visit(point: DoughPoint) {
    const target = work.points[recorded.current.length];
    if (!target || Math.hypot(point.x - target.x, point.y - target.y) > DOUGH_RADIUS) return;
    const next = [...recorded.current, { x: Math.round(point.x), y: Math.round(point.y) }];
    recorded.current = next;
    setPoints(next);
    kitchenPrepSound(true, true);
  }
  function move(point: DoughPoint) {
    const from = last.current ?? point;
    // Sample the actual stroke so a quick drag cannot jump over a guide between pointer events.
    const samples = Math.max(1, Math.ceil(Math.hypot(point.x - from.x, point.y - from.y) / 5));
    for (let n = 1; n <= samples; n++) visit({ x: from.x + (point.x - from.x) * n / samples, y: from.y + (point.y - from.y) * n / samples });
    last.current = point;
  }
  const location = (event: React.PointerEvent<SVGSVGElement>): DoughPoint | null => {
    const matrix = event.currentTarget.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
  };
  return <div className={styles.doughStation}>
    <div className={styles.doughHeading}><strong>{work.verb}</strong><span>{points.length}/{work.points.length}</span></div>
    <p>{complete ? "Ready for the oven. Your dough work stays with this batch." : work.hint}</p>
    <svg viewBox="0 0 300 180" className={styles.doughBoard} role="img" aria-label={`${work.verb}: ${points.length} of ${work.points.length} marks worked`}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        held.current = true;
        last.current = null;
        const point = location(event);
        if (point) move(point);
      }}
      onPointerMove={event => { if (held.current) { const point = location(event); if (point) move(point); } }}
      onPointerUp={() => { held.current = false; last.current = null; }}
      onPointerCancel={() => { held.current = false; last.current = null; }}>
      <rect x="2" y="2" width="296" height="176" rx="18" fill="#c88b57" stroke="#75452e" strokeWidth="3"/>
      {[28, 68, 108, 148].map(y => <path key={y} d={`M8 ${y} Q140 ${y - 9} 292 ${y}`} fill="none" stroke="#eab984" opacity=".65"/>)}
      <ellipse cx="150" cy="99" rx="121" ry="70" fill="#fff1ce" opacity=".45"/>
      {dish === "bread" ? <>
        <rect x={67 - points.length * 2} y="34" width={166 + points.length * 4} height="107" rx={49 - points.length * 2} fill="#f6ce8b" stroke="#b77b43" strokeWidth="3"/>
        {[0, 1, 2].map(i => <path key={i} d={`M85 ${60 + i * 30}H215`} stroke={points.length >= (i + 1) * 2 ? "#cb9554" : "#fff7db"} strokeWidth="9" strokeLinecap="round"/>)}
      </> : dish === "biscuits" ? <>
        <rect x="48" y="20" width="204" height="140" rx="34" fill="#efd399" stroke="#a77743" strokeWidth="3"/>
        {work.points.map(({ x, y }, i) => <g key={i}>
          <circle cx={x} cy={y} r="27" fill={i < points.length ? "#ffe8af" : "none"} stroke={i < points.length ? "#a36b39" : "#ddbd85"} strokeWidth="3"/>
          {i < points.length && <path d={`M${x - 12} ${y + 5}q12 7 24 0`} fill="none" stroke="#cba169" strokeWidth="2"/>}
        </g>)}
      </> : <>
        <ellipse cx="150" cy="94" rx="120" ry="72" fill={dish === "cake" ? "#81bcae" : "#b77a46"} stroke="#75452e" strokeWidth="3"/>
        <ellipse cx="150" cy="86" rx={dish === "cake" ? 105 : 111} ry={dish === "cake" ? 59 : 63} fill="#f8db9d" stroke="#c39862" strokeWidth="3"/>
        {dish === "cake" ? <>
          <path d={`M150 90c-40-30 65-45 54-3s-111 50-108-2 109-65 143-4`} fill="none" stroke="#d5a865" strokeWidth="5" strokeLinecap="round" opacity={.25 + points.length / 12}/>
          {work.points.slice(points.length).map(({ x, y }, i) => <ellipse key={i} cx={x} cy={y} rx="7" ry="5" fill="#fff0c9"/>)}
        </> : work.points.slice(0, points.length).map(({ x, y }, i) => <path key={i} d={`M${x - 6} ${y - 4}l6 9 6-9`} fill="none" stroke="#ad733b" strokeWidth="4" strokeLinecap="round"/>)}
      </>}
      {work.points.map(({ x, y }, i) => i < points.length ? <circle key={i} cx={x} cy={y} r="5" fill="#287560"/> :
        <g key={i} opacity={i === points.length ? 1 : .25}>
          <circle cx={x} cy={y} r="16" fill="#fffbea" stroke="#287560" strokeWidth="2" strokeDasharray="4 3"/>
          <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#245a4c">{i + 1}</text>
        </g>)}
    </svg>
    <div className={styles.doughActions}>
      {!complete && <button onClick={() => visit(work.points[recorded.current.length])}>Work next mark</button>}
      <button className={styles.action} disabled={!points.length} onClick={() => onDone(points)}>{complete ? "Dough ready · finish mixing" : "Use this dough"}</button>
    </div>
  </div>;
}
