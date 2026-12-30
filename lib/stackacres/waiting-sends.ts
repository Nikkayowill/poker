/**
 * Actions that hold their request until an earlier one is answered: a sowing behind its bed, a swing behind the
 * last swing. A page being destroyed never gets that answer, so `sendNow` lets them all go. The server may then
 * refuse one that arrived early, which is no worse than never sending it.
 */
export function waitingSends() {
  const waiting = new Set<() => void>();
  return {
    /** Settles when `earlier` does, or at once on `sendNow`. */
    after(earlier: Promise<unknown>): Promise<void> {
      return new Promise((resolve) => {
        const go = () => {
          waiting.delete(go);
          resolve();
        };
        waiting.add(go);
        void earlier.then(go, go);
      });
    },
    sendNow(): void {
      for (const go of [...waiting]) go();
    },
  };
}
