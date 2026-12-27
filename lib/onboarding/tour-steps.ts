import type { DriveStep } from "driver.js";

export const LOBBY_TOUR_STEPS: DriveStep[] = [
  {
    element: '[data-tour="game-tiles"]',
    popover: {
      title: "Three ways to play",
      description:
        "Hold'em is the main event, but Ante Up and StackAcres are both one tap away — same Gold balance, same account.",
    },
  },
  {
    element: '[data-tour="seat-row"]',
    popover: {
      title: "Grab an open seat",
      description:
        "Tap any open table to set your buy-in and sit down. No lobby queue, no waiting on a host.",
    },
  },
  {
    element: '[data-tour="gold-balance"]',
    popover: {
      title: "That's your Gold",
      description: "Every game shares one balance. Win a hand here, spend it at Ray's shop in StackAcres later.",
    },
  },
];

export const TABLE_TOUR_STEPS: DriveStep[] = [
  {
    element: '[data-tour="action-bar"]',
    popover: {
      title: "Fold, call, or raise",
      description: "Your options live here, and only here — greyed out the instant it isn't your turn.",
    },
  },
  {
    element: '[data-tour="chip-stack"]',
    popover: {
      title: "The pot",
      description: "Every bet this hand lands here. It updates the moment anyone acts, and clears the second a hand pays out.",
    },
  },
  {
    element: '[data-tour="turn-timer"]',
    popover: {
      title: "The clock is real",
      description: "You get 15 seconds to act. Let it run out and you're auto-folded — nobody holds up the table.",
    },
  },
];

/** The farm is a canvas, so `farm-world` covers all of it; there is no DOM node per bed or NPC. */
export const STACKACRES_TOUR_STEPS: DriveStep[] = [
  {
    element: '[data-tour="sa-kit-key"]',
    popover: {
      title: "Use button and kit key",
      description: "Face a square and the big Use button lights up with the one job that fits: dig, plant, water, harvest, talk. The tool comes out on its own. This small key swaps seeds, and holding it opens the kit to pick a tool by hand.",
    },
  },
  {
    element: '[data-tour="sa-farm-world"]',
    popover: {
      title: "Tap to work the land",
      description: "Tap the ground to walk there, or tap a bed, animal, or building to use it. Sell what you grow at the grain elevator, general store and sale barn in town.",
    },
  },
  {
    element: '[data-tour="sa-gold-balance"]',
    popover: {
      title: "One shared balance",
      description: "This is the same Gold from the tables. Spend it here on land, buildings and stock — win it back at the tables.",
    },
  },
];
