/** Safari plays <audio> through the iPhone's silent switch by default; the AudioSession API makes it obey. */
export function respectSilentSwitch() {
  if (typeof navigator === "undefined") return;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (!session) return;
  try {
    session.type = "ambient";
  } catch {
    // Older/other engines may expose the property but reject the value;
    // silent audio effects are the pre-existing behavior, not a regression.
  }
}
