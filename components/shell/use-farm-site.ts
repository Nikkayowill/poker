"use client";

import { useSyncExternalStore } from "react";
import { isStackAcresSiteHost } from "@/lib/stackacres/site";

const never = () => () => {};

/** True when this page is open at the farm's own address. False on the server and until hydration. */
export function useFarmSite(): boolean {
  return useSyncExternalStore(never, () => isStackAcresSiteHost(window.location.host), () => false);
}
