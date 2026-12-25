import { useEffect } from "react";

const PING_MS = 60_000;

/**
 * Tells the server once a minute that the farm is open and on screen. The
 * server works out the seconds (lib/server/stackacres-playtime.ts); this sends
 * no time at all. A hidden tab sends nothing, so it does not count.
 */
export function useFarmPlaytime(playing: boolean, farmFetch: (path: string, init: RequestInit) => Promise<Response>): void {
  useEffect(() => {
    // The title screen is not play time, and no save is open yet for the ping to mark played.
    if (!playing) return;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      void farmFetch("/api/stackacres/playtime", { method: "POST", keepalive: true }).catch(() => {
        // A missed ping only makes the count a little lower.
      });
    };
    ping();
    const timer = window.setInterval(ping, PING_MS);
    return () => window.clearInterval(timer);
  }, [playing, farmFetch]);
}
