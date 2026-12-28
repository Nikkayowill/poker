import { useCallback, useEffect, useRef, useState } from "react";
import { mergeBooks, newBook, parseBook, readBook, sameBook, type FishingBook } from "@/lib/stackacres/fishing-trips";

type FarmFetch = (path: string, init?: RequestInit) => Promise<Response>;

const BOOK_PATH = "/api/stackacres/fishing-book";
/** Long enough that a run of casts is one save, short enough that closing the tab rarely beats it. */
const SAVE_AFTER_MS = 3_000;

/**
 * The fishing book: keepsakes only, never used for inventory, currency or the server's records.
 *
 * It lives in this browser, so it is there at once and works offline, and a copy is kept with the farm so a new
 * phone has it too. The two are joined, never replaced (`mergeBooks`), whichever arrives first.
 */
export function useFishingBook(farmFetch?: FarmFetch) {
  const [entry, setEntry] = useState(() => ({ key: "", book: newBook() }));
  /** What the account is known to hold for `key`, so nothing is sent that it already has. */
  const kept = useRef<{ key: string; book: FishingBook | null } | null>(null);
  const fetchRef = useRef(farmFetch);
  useEffect(() => {
    fetchRef.current = farmFetch;
  });

  const join = useCallback((key: string, theirs: FishingBook) => {
    kept.current = { key, book: theirs };
    setEntry((before) => {
      if (before.key !== key) return before;
      const joined = mergeBooks(before.book, theirs);
      return sameBook(joined, before.book) ? before : { key, book: joined };
    });
  }, []);

  const load = useCallback((slot: string) => {
    const key = `sa-fishing-book:v1:${slot}`;
    try {
      setEntry({ key, book: readBook(localStorage.getItem(key)) });
    } catch {
      setEntry({ key, book: newBook() });
    }
    kept.current = null;
    const request = fetchRef.current;
    if (!request) return;
    void request(BOOK_PATH, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const book = parseBook(((await response.json()) as { book?: unknown }).book);
        if (book) join(key, book);
        else kept.current = { key, book: null };
      })
      .catch(() => {
        // Offline or a blip: this device's copy is whole on its own, and the next catch tries again.
      });
  }, [join]);

  const update = useCallback((change: (before: FishingBook) => FishingBook) => {
    setEntry((before) => ({ key: before.key, book: change(before.book) }));
  }, []);

  useEffect(() => {
    if (!entry.key) return;
    try {
      localStorage.setItem(entry.key, JSON.stringify(entry.book));
    } catch {
      // Keep the trip available in memory when storage is unavailable.
    }
  }, [entry]);

  useEffect(() => {
    const { key, book } = entry;
    if (!key || !fetchRef.current) return;
    const known = kept.current?.key === key ? kept.current.book : null;
    // Nothing to tell the account: it has this already, or there is nothing in the book yet.
    if (known ? sameBook(book, known) : sameBook(book, newBook())) return;
    const send = (keepalive: boolean) => {
      const request = fetchRef.current;
      if (!request) return;
      void request(BOOK_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ book }),
        keepalive,
      })
        .then(async (response) => {
          if (!response.ok) return;
          const joined = parseBook(((await response.json()) as { book?: unknown }).book);
          if (joined) join(key, joined);
        })
        .catch(() => {
          // Still in this browser. The next change sends it again.
        });
    };
    const timer = window.setTimeout(() => send(false), SAVE_AFTER_MS);
    // A tab put away or closed before the timer: send now, and let the browser finish it.
    const onHidden = () => {
      if (document.visibilityState !== "hidden") return;
      window.clearTimeout(timer);
      send(true);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [entry, join]);

  return { book: entry.book, load, update };
}
