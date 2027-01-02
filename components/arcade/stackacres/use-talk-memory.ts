import { useCallback, useEffect, useRef, useState } from "react";
import { joinTalkRecords, parseTalkRecord, readTalkRecord, talkChanges, writeTalkRecord, type TalkRecord } from "@/lib/stackacres/talk/memory";

type FarmFetch = (path: string, init?: RequestInit) => Promise<Response>;

const PATH = "/api/stackacres/talk-memory";
/** Long enough that one conversation is one save. */
const SAVE_AFTER_MS = 4_000;

/**
 * Keeps what the townspeople remember in step with the farm's own copy. `load` when a farm opens, `talked` whenever
 * someone has said something. Ray uses the same memory for introductions.
 */
export function useTalkMemory(farmFetch: FarmFetch, currentSave: () => string | null) {
  /** The farm in play and what its own copy is known to hold. `theirs` is null until that has been read. */
  const open = useRef<{ save: string; theirs: TalkRecord | null } | null>(null);
  const [record, setRecord] = useState<TalkRecord>({});
  const timer = useRef<number | null>(null);

  const takeIn = useCallback((save: string, answer: unknown): boolean => {
    const theirs = parseTalkRecord((answer as { talk?: unknown } | null)?.talk);
    if (open.current?.save !== save) return false;
    open.current.theirs = theirs ?? {};
    if (theirs) {
      const merged = joinTalkRecords(theirs, readTalkRecord(save));
      writeTalkRecord(save, merged);
      setRecord(merged);
    }
    return theirs !== null;
  }, []);

  const send = useCallback((keepalive = false) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (!open.current) return;
    const { save, theirs } = open.current;
    // `farmFetch` writes to whichever farm is chosen now, and one farm's memories must never reach another.
    if (currentSave() !== save) return;
    const talk = talkChanges(readTalkRecord(save), theirs ?? {});
    if (Object.keys(talk).length === 0) return;
    void farmFetch(PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ talk }), keepalive })
      .then(async (response) => {
        if (response.ok) takeIn(save, await response.json());
      })
      .catch(() => {
        // Still on this device. The next talk, or the next visit, sends it again.
      });
  }, [currentSave, farmFetch, takeIn]);

  const load = useCallback((save: string) => {
    if (open.current?.save === save) return;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    open.current = { save, theirs: null };
    setRecord(readTalkRecord(save));
    void farmFetch(PATH, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        takeIn(save, await response.json());
        // What this device remembers from before the farm kept a copy, or from a visit offline.
        if (open.current?.save === save) send();
      })
      .catch(() => {});
  }, [farmFetch, send, takeIn]);

  const talked = useCallback(() => {
    if (open.current) setRecord(readTalkRecord(open.current.save));
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => send(), SAVE_AFTER_MS);
  }, [send]);

  useEffect(() => {
    // A tab put away before the timer: send now, and let the browser finish it.
    const onHidden = () => {
      if (document.visibilityState === "hidden" && timer.current !== null) send(true);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      if (timer.current !== null) send(true);
    };
  }, [send]);

  return { load, talked, record };
}
