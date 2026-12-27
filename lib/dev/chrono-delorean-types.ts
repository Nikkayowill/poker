export interface ChronoDeloreanStatus {
  enabled: boolean;
  /** The currently stored offset, in milliseconds, signed. */
  offsetMs: number;
  realNowIso: string;
  simulatedNowIso: string;
}
