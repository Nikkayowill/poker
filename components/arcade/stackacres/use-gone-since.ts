import { useEffect, useRef, useState, type RefObject } from "react";
import { goneSince, readSeenStock, writeSeenStock, type Shelf, type Stock } from "@/lib/stackacres/stock-gone";

/** What sold while the player was out, told on the first look only. Null stock is a business they do not own. */
export function useGoneSince(shelf: Shelf, saveRef: RefObject<string>, stock: Stock | null): string | null {
  const [gone, setGone] = useState<string | null>(null);
  const looked = useRef(false);
  useEffect(() => {
    if (!stock) return;
    const line = looked.current ? null : goneSince(readSeenStock(shelf, saveRef.current), stock);
    looked.current = true;
    writeSeenStock(shelf, saveRef.current, stock);
    if (line) window.setTimeout(() => setGone(line), 0);
  }, [shelf, saveRef, stock]);
  return gone;
}
