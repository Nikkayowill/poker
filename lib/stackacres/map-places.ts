/**
 * Somewhere the farmer can be standing, for the places that have a name of their own on screen.
 *
 * The world map (./map-layout.ts, components/arcade/stackacres/stackacres-map-sheet.tsx) is read-only now:
 * the areas are joined by gates the farmer walks through (the Homestead's west gate onto the Country Road and
 * on to the City, its east gate to the Far Field, its north trail to the Deep Woods), and the map only shows
 * where they are. The Crop Fields are wild ground inside the Homestead rather than an area of their own.
 */

import type { ZoneId } from "./zones";

export type MapPlaceId = ZoneId | "cropfields" | "city" | "roadside" | "farfield" | "thicket";
