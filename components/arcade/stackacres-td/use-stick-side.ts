"use client";

import { pagePref, useTouchScreen } from "./page-pref";

/** Which thumb walks him. The stick sits on that side and the keys on the other. */
export type Side = "left" | "right";

/** The stylesheet mirrors the thumb controls from this (67-stackacres-mobile-polish.css). */
const stickSide = pagePref<Side>({ storageKey: "stackacres.stick-side.v1", mark: "saStick", values: ["left", "right"] });

export const saveStickSide = stickSide.save;
export const useStickSideOnPage = stickSide.useOnPage;

/** The saved side, and whether this device has a screen to touch at all. */
export function useStickSide(): { side: Side; offered: boolean } {
  return { side: stickSide.useValue(), offered: useTouchScreen() };
}

/** How big the thumb controls and the keys round the map are drawn. */
export type KeySize = "normal" | "large";

const keySize = pagePref<KeySize>({ storageKey: "stackacres.key-size.v1", mark: "saKeys", values: ["normal", "large"] });

export const saveKeySize = keySize.save;
export const useKeySizeOnPage = keySize.useOnPage;
export const useKeySize = keySize.useValue;
