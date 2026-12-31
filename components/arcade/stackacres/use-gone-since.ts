import { useEffect, useRef, useState, type RefObject } from "react";
import { goneSince, readSeenStock, writeSeenStock, type Shelf, type Stock } from "@/lib/stackacres/stock-gone";

/**
 * What sold while the player was out, told on the first look only. `read` gives the stock as it stands and is null for
 * a business they do not own. It is read again on leaving, so what sold in front of them is not told next time.
 */
export function useGoneSince(shelf: Shelf, saveRef: RefObject<string>, read: (() => Stock) | null): string | null {
  const [gone, setGone] = useState<string | null>(null);
  const looked = useRef(false);
  useEffect(() => {
    if (!read) return;
    const save = saveRef.current;
    const line = looked.current ? null : goneSince(readSeenStock(shelf, save), read());
    looked.current = true;
    writeSeenStock(shelf, save, read());
    if (line) window.setTimeout(() => setGone(line), 0);
    return () => writeSeenStock(shelf, save, read());
  }, [shelf, saveRef, read]);
  return gone;
}
