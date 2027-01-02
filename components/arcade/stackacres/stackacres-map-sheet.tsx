"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import overview from "@/public/stackacres-td/map/overview.json";
import { MAP_AREA_NAMES, layoutMap, mapExtent, pinNoteFits, pinPoint, type MapPin as FarmerPin } from "@/lib/stackacres/map-layout";

interface StackAcresMapSheetProps {
  gymOpen: boolean;
  marketOpen: boolean;
  owned: readonly string[];
  readPin: () => FarmerPin | null;
  /** The label to pick out: where the player's next step is. */
  goalPlace?: string;
  onClose: () => void;
}

const PIN_REFRESH_MS = 500;

const MIN_SCALE = 3;
const MAX_SCALE = 4;

export function StackAcresMapSheet({ readPin, goalPlace, onClose, gymOpen, marketOpen, owned }: StackAcresMapSheetProps) {
  const { closeButtonRef } = useModalDismiss(onClose);
  const [pin, setPin] = useState<FarmerPin | null>(() => readPin());
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(MAX_SCALE);
  const layout = useMemo(() => layoutMap(scale), [scale]);

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const extent = mapExtent();
    const refit = () => {
      const fit = Math.min((box.clientHeight - 16) / extent.h, (box.clientWidth - 16) / extent.w);
      setScale(Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.floor(fit * 10) / 10)));
    };
    refit();
    const watcher = new ResizeObserver(refit);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setPin(readPin()), PIN_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [readPin]);

  const firstPin = useRef(pin);
  useEffect(() => {
    const box = scroller.current;
    if (!box || !firstPin.current) return;
    const at = pinPoint(layout, firstPin.current, scale);
    box.scrollLeft = Math.max(0, at.left - box.clientWidth / 2);
    box.scrollTop = Math.max(0, at.top - box.clientHeight / 2);
  }, [layout, scale]);

  const open = (door?: string) => door === "gym" ? gymOpen : door === "grocery" ? marketOpen : Boolean(door);
  const here = pin ? pinPoint(layout, pin, scale) : null;

  return (
    <div className="sa-sheet-scrim" role="dialog" aria-modal="true" aria-label="The map">
      <div className="sa-sheet sa-map-sheet">
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <MapPin size={13} aria-hidden="true" /> The map
            </p>
            <h2>{pin ? `You are at ${MAP_AREA_NAMES[pin.area]}` : "Around StackAcres"}</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="sa-sheet-close"
            aria-label="Close the map"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div ref={scroller} className="sa-map-world" role="img" aria-label="Map of the farm, the road, the town and the woods">
          <div className="sa-map-canvas" style={{ width: layout.width, height: layout.height }}>
            {layout.areas.map((area) => (
              <figure
                key={area.id}
                className={clsx("sa-map-area", { "is-here": pin?.area === area.id })}
                style={{ left: area.left, top: area.top, width: area.width, height: area.height }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a 4px-a-tile thumbnail the exporter wrote */}
                <img src={`/stackacres-td/map/${area.id}.png`} width={area.width} height={area.height} alt="" draggable={false} />
                <figcaption className="sa-map-area-name">{area.name}</figcaption>
                {area.id === "city" && overview.areas.city.homes.map(home => (
                  <span key={home.id} className={clsx("sa-map-home", { "is-owned": owned.includes(home.id) })}
                    style={{ left: home.x * scale, top: home.y * scale }} />
                ))}
                {area.labels.map((label) => (
                  <span key={`${label.text}-${label.left}-${label.top}`} className={clsx("sa-map-label", { "is-open": open(label.door) || label.text === "Bakery", "is-goal": label.text === goalPlace })} style={{ left: label.left, top: label.top }}>
                    {label.text}
                  </span>
                ))}
              </figure>
            ))}
            {here && (
              <span key={pin?.area} className="sa-map-pin" style={{ left: here.left, top: here.top }} aria-hidden="true">
                <span className="sa-map-pin-dot" />
                {pinNoteFits(layout, here) && <span className="sa-map-pin-note">You</span>}
              </span>
            )}
          </div>
        </div>
        <p className="sa-map-hint">Green labels mark entrances. Gold dots mark homes and blue dots mark yours. Drag to look around.</p>
      </div>
    </div>
  );
}
