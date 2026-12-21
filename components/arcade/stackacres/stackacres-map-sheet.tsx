"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { MAP_AREA_NAMES, layoutMap, mapExtent, pinPoint, type MapPin as FarmerPin } from "@/lib/stackacres/map-layout";

/**
 * The world map: every outdoor place, laid out the way the gates join them, with the farmer on it.
 *
 * It is a picture and nothing else. There is nothing to tap, and nothing on it takes you anywhere: the
 * Homestead's west gate leads onto the Country Road and the road on to Town Square, the east gate to the Far
 * Field and the north trail to the Deep Woods, and you walk each of them (2026-12-18, Kayo: "a true farming
 * sim instead of a clickable menu"). The pin follows the farmer while the map is open.
 *
 * This replaced the How to Play modal and the standing hint caption (Kayo, 2026-09-17): a player who can see
 * the whole farm does not need a wall of rules.
 */

export interface StackAcresMapSheetProps {
  /** Where the farmer is right now, read fresh on every call. */
  readPin: () => FarmerPin | null;
  onClose: () => void;
}

/** How often the pin catches up with a farmer who is walking while the map is open. */
const PIN_REFRESH_MS = 500;

/** The smallest scale the map is drawn at (screen pixels to a map tile): below it the names cannot be read. */
const MIN_SCALE = 3;
const MAX_SCALE = 4;

export function StackAcresMapSheet({ readPin, onClose }: StackAcresMapSheetProps) {
  const { closeButtonRef } = useModalDismiss(onClose);
  const [pin, setPin] = useState<FarmerPin | null>(() => readPin());
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(MAX_SCALE);
  const layout = useMemo(() => layoutMap(scale), [scale]);

  // Fit the whole world in the box when it can be read at that size, and otherwise draw it at the smallest
  // readable size and let it scroll.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const extent = mapExtent();
    const refit = () => {
      const fit = Math.min((box.clientHeight - 16) / extent.h, (box.clientWidth - 16) / extent.w);
      setScale(Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.floor(fit * 10) / 10)));
    };
    refit();
    // A phone turned sideways with the map open changes the box.
    const watcher = new ResizeObserver(refit);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setPin(readPin()), PIN_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [readPin]);

  // Open centred on the farmer: the whole world can be bigger than a phone's screen.
  const firstPin = useRef(pin);
  useEffect(() => {
    const box = scroller.current;
    if (!box || !firstPin.current) return;
    const at = pinPoint(layout, firstPin.current, scale);
    box.scrollLeft = Math.max(0, at.left - box.clientWidth / 2);
    box.scrollTop = Math.max(0, at.top - box.clientHeight / 2);
  }, [layout, scale]);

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
                {area.labels.map((label) => (
                  <span key={`${label.text}-${label.left}-${label.top}`} className="sa-map-label" style={{ left: label.left, top: label.top }}>
                    {label.text}
                  </span>
                ))}
              </figure>
            ))}
            {here && (
              <span key={pin?.area} className="sa-map-pin" style={{ left: here.left, top: here.top }} aria-hidden="true">
                <span className="sa-map-pin-dot" />
                <span className="sa-map-pin-note">You</span>
              </span>
            )}
          </div>
        </div>
        <p className="sa-map-hint">Walk out through the edge of an area to reach the next. Scroll to look around.</p>
      </div>
    </div>
  );
}
