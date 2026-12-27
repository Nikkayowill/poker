import { useCallback, useEffect, useState } from "react";
import { newBook, readBook, type FishingBook } from "@/lib/stackacres/fishing-trips";

/** Local keepsakes only. Never used for inventory, currency or the server's records. */
export function useFishingBook() {
  const [entry, setEntry] = useState(() => ({ key: "", book: newBook() }));
  const load = useCallback((slot: string) => {
    const key = `sa-fishing-book:v1:${slot}`;
    try {
      setEntry({ key, book: readBook(localStorage.getItem(key)) });
    } catch {
      setEntry({ key, book: newBook() });
    }
  }, []);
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
  return { book: entry.book, load, update };
}
