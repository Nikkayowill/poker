/** Somewhere the farmer can be standing, for the places that have a name of their own on screen. */

import type { ZoneId } from "./zones";

export type MapPlaceId = ZoneId | "cropfields" | "city" | "roadside" | "farfield" | "thicket";
