import { useEffect, useRef, useState } from "react";
import { serverNow } from "@/lib/stackacres/server-clock";
import { castPowerAt } from "@/lib/stackacres-td/fishing-cast";
import { POT_SITES, haulTarget, soakRemaining, tendPot, type Angler, type PotSite } from "@/lib/stackacres/fishing-trips";

const sites = Object.keys(POT_SITES) as PotSite[];

function Haul({ site, onTag }: { site: PotSite; onTag: () => void }) {
  const [pulls, setPulls] = useState(0);
  const [miss, setMiss] = useState(false);
  const cursor = useRef<HTMLSpanElement>(null);
  const position = useRef(0);
  const target = haulTarget(site, pulls);
  useEffect(() => {
    const start = performance.now();
    const speed = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? .42 : .8;
    let frame = 0;
    const paint = (time: number) => {
      position.current = castPowerAt((time - start) * speed);
      if (cursor.current) cursor.current.style.left = `${position.current * 100}%`;
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []);
  function pull() {
    const hit = Math.abs(position.current - target.power) <= target.radius;
    setMiss(!hit);
    if (hit && pulls + 1 === target.needed) onTag();
    else setPulls(Math.max(0, pulls + (hit ? 1 : -1)));
  }
  return (
    <>
      <div className="sa-haul-meter" aria-hidden="true">
        <i style={{ left: `${100 * (target.power - target.radius)}%`, width: `${200 * target.radius}%` }} />
        <span ref={cursor} />
      </div>
      <button type="button" onClick={pull}>{miss ? "Slack! " : ""}Pull in gold · {pulls}/{target.needed}</button>
    </>
  );
}

export function HarbourSkiff({ angler: { book, update }, onBack }: { angler: Angler; onBack: () => void }) {
  const [site, setSite] = useState<PotSite | null>(null);
  const [sailing, setSailing] = useState(false);
  const [now, setNow] = useState(serverNow);
  const [news, setNews] = useState("");
  const boat = site ? POT_SITES[site] : { x: 32, y: 106 };
  useEffect(() => {
    const clock = window.setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    if (!sailing) return;
    const timer = window.setTimeout(() => setSailing(false), 1100);
    return () => clearTimeout(timer);
  }, [sailing]);
  function sail(to: PotSite) {
    setSite(to);
    setSailing(true);
    setNews("");
  }
  function tend(where: PotSite, action: "set" | "tag") {
    const time = serverNow();
    update((b) => tendPot(b, where, time, action));
    setNews(action === "tag" ? `${POT_SITES[where].catch} tagged and released!` : "");
  }
  function status(where: PotSite) {
    const pot = book.pots[where];
    const left = soakRemaining(pot.setAt, now);
    return !pot.setAt ? POT_SITES[where].catch : left ? `${Math.ceil(left / 1000)}s soak` : "Ready to haul";
  }
  function advice() {
    if (sailing) return "Under way…";
    if (!site) return "Pick a site. Soak a pot for 38 seconds, then time your pulls.";
    const pot = book.pots[site];
    if (pot.setAt && !soakRemaining(pot.setAt, now)) return "Ready to haul. Pull while the marker is in the gold.";
    if (pot.setAt) return "Pot set. You can fish ashore while it soaks.";
    return news || `${POT_SITES[site].catch} · ${pot.tagged} tagged`;
  }
  return (
    <div className="sa-skiff">
      <h3>Harbour survey</h3>
      <svg viewBox="0 0 320 135" role="img" aria-label={`Skiff · ${site ? POT_SITES[site].name : "Pier"}`}>
        <rect width="320" height="135" fill="#145269"/>
        <path fill="#216d78" d="M0 0H184Q156 75 75 66T0 110ZM320 35Q250 29 202 89T88 135H320Z"/>
        <path fill="#40988c" d="M0 0H110L87 16L50 16L20 60L0 64ZM320 60L276 68L256 102L190 135H320Z"/>
        <path fill="#8daa5b" stroke="#f6cd83" strokeWidth="4" d="M-5 56L34 28V12H60V-5H-5ZM325 85L281 101V118H245V142H325ZM-5 79H10V114H41L54 140H-5Z"/>
        <path stroke="#ebaf69" strokeWidth="6" d="M4 104H29"/>
        <g opacity=".55" stroke="#9ef3da">
          {Array.from({ length: 36 }, (_, i) => <path key={i} d={`M${(i * 73) % 307} ${12 + i * 29 % 116}l3 1 4 -1 4 1`}/>)}
        </g>
        <path fill="none" stroke="#f6e0ab" strokeDasharray="3 4" d="M32 106L88 40L239 91L32 106"/>
        {sites.map((id) => <g key={id} transform={`translate(${POT_SITES[id].x} ${POT_SITES[id].y})`}>
          <circle r="10" fill="none" stroke="#f8d47b" />
          <path fill={book.pots[id].setAt ? "#fa6440" : "#fffada"} d="M-3 -5H3L4 2H-4Z"/>
          <text y="-15" fill="#fff8ce" fontSize="10" textAnchor="middle">{POT_SITES[id].name}</text>
        </g>)}
        <g className="sa-skiff-boat" style={{ transform: `translate(${boat.x}px, ${boat.y + 6}px)` }}>
          <path fill="#17283a" d="M-14 -4H15L8 4H-10Z"/>
          <path fill="#ffe6af" d="M-14 -5H15L11 -1H-12ZM-7 -12H3L7 -6H-7Z"/>
          <path fill="#bc5633" d="M-9 -14H4V-11H-9ZM-12 -1H11L9 1H-11Z"/>
          <path fill="#265368" d="M-5 -10H-2V-7H-5ZM0 -10H2L4 -7H0Z"/>
        </g>
      </svg>
      <div className="sa-trip-actions">
        {sites.map((id) => <button key={id} type="button" disabled={sailing || site === id} onClick={() => sail(id)}>
          {POT_SITES[id].name}<br/>{status(id)}
        </button>)}
      </div>
      <p role="status">{advice()}</p>
      {!sailing && site && (!book.pots[site].setAt
        ? <button type="button" onClick={() => tend(site, "set")}>Set {POT_SITES[site].catch.toLowerCase()} pot</button>
        : !soakRemaining(book.pots[site].setAt, now) && <Haul site={site} onTag={() => tend(site, "tag")} />)}
      <button type="button" onClick={onBack}>Back to pier</button>
    </div>
  );
}
