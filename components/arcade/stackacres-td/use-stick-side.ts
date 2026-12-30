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

/** Where the stick's middle is: always the same spot, or wherever the thumb comes down near it. */
export type StickStyle = "fixed" | "floating";

const stickStyle = pagePref<StickStyle>({ storageKey: "stackacres.stick-style.v1", mark: "saStickStyle", values: ["fixed", "floating"] });

export const saveStickStyle = stickStyle.save;
export const useStickStyleOnPage = stickStyle.useOnPage;
export const useStickStyle = stickStyle.useValue;
/** Read at the moment a thumb comes down, from the mark the page already carries. */
export const stickFloats = (): boolean => document.documentElement.dataset.saStickStyle === "floating";

/** Whether tools and catches are felt: a phone's buzz, a controller's rumble. */
export type Buzz = "on" | "off";

/** `lib/stackacres/haptics.ts` reads this mark, so it needs nothing from React. */
const buzzPref = pagePref<Buzz>({ storageKey: "stackacres.buzz.v1", mark: "saBuzz", values: ["on", "off"] });

export const saveBuzz = buzzPref.save;
export const useBuzzOnPage = buzzPref.useOnPage;
export const useBuzz = buzzPref.useValue;
