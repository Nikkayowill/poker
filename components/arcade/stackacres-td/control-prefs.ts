"use client";

// The choices a player makes about the controls: each is kept on the browser and marked on the page, where the
// stylesheet (67-stackacres-mobile-polish.css) and the code that reads a thumb or a controller find it.

import { pagePref, useTouchScreen } from "./page-pref";

/** Which thumb walks him. The stick sits on that side and the keys on the other. */
export type Side = "left" | "right";

/** The stylesheet mirrors the thumb controls from this (67-stackacres-mobile-polish.css). */
const stickSide = pagePref<Side>({ storageKey: "stackacres.stick-side.v1", mark: "saStick", values: ["left", "right"] });

export const saveStickSide = stickSide.save;

/** The saved side, and whether this device has a screen to touch at all. */
export function useStickSide(): { side: Side; offered: boolean } {
  return { side: stickSide.useValue(), offered: useTouchScreen() };
}

/** How big the thumb controls and the keys round the map are drawn. */
export type KeySize = "normal" | "large";

const keySize = pagePref<KeySize>({ storageKey: "stackacres.key-size.v1", mark: "saKeys", values: ["normal", "large"] });

export const saveKeySize = keySize.save;
export const useKeySize = keySize.useValue;

/** Where the stick's middle is: always the same spot, or wherever the thumb comes down near it. */
export type StickStyle = "fixed" | "floating";

const stickStyle = pagePref<StickStyle>({ storageKey: "stackacres.stick-style.v1", mark: "saStickStyle", values: ["fixed", "floating"] });

export const saveStickStyle = stickStyle.save;
export const useStickStyle = stickStyle.useValue;
/** Read at the moment a thumb comes down, from the mark the page already carries. */
export const stickFloats = (): boolean => document.documentElement.dataset.saStickStyle === "floating";

/** Whether tools and catches are felt: a phone's buzz, a controller's rumble. */
export type Buzz = "on" | "off";

/** `lib/stackacres/haptics.ts` reads this mark, so it needs nothing from React. */
const buzzPref = pagePref<Buzz>({ storageKey: "stackacres.buzz.v1", mark: "saBuzz", values: ["on", "off"] });

export const saveBuzz = buzzPref.save;
export const useBuzz = buzzPref.useValue;

/** Which face button of a controller presses things: the lower one, or the right-hand one as Nintendo has it. */
export type PadConfirm = "lower" | "right";

const padConfirm = pagePref<PadConfirm>({ storageKey: "stackacres.pad-confirm.v1", mark: "saPadConfirm", values: ["lower", "right"] });

export const savePadConfirm = padConfirm.save;
export const usePadConfirm = padConfirm.useValue;
/** Read every frame a controller is read, from the mark the page already carries. */
export const confirmsOnRight = (): boolean => document.documentElement.dataset.saPadConfirm === "right";

/**
 * Marks the page with every saved choice for as long as the game is up, title screen included: a controller is
 * read there too. Mount once.
 */
export function useControlPrefsOnPage(): void {
  stickSide.useOnPage();
  keySize.useOnPage();
  stickStyle.useOnPage();
  buzzPref.useOnPage();
  padConfirm.useOnPage();
}
