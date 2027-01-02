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
      description: "Every game shares one balance. Win a hand here, spend it at the General Store in StackAcres later.",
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
      description: "You get 15 seconds to act. Let it run out and you check if that's free, or fold — nobody holds up the table.",
    },
  },
];

/** The farm is a canvas, so `farm-world` covers all of it; there is no DOM node per bed or NPC. */
export const STACKACRES_TOUR_STEPS: DriveStep[] = [
  {
    element: '[data-tour="sa-farm-world"]',
    popover: {
      title: "Getting around",
      // The spotlight is the whole farm, so the card would sit in the middle, on top of the farmer.
      popoverClass: "sa-tour sa-tour-aside",
      description: "Tap the ground to walk there. Tap a weed, a bed, a person or a building to use it. Ray left you a letter on the step by the front door.",
    },
  },
  {
    element: '[data-tour="sa-kit-key"]',
    popover: {
      title: "Your kit",
      description: "The right tool comes out on its own. Tap this to change seeds, or hold it to pick a tool yourself.",
    },
  },
  {
    element: '[data-tour="sa-gold-balance"]',
    popover: {
      title: "Your Gold",
      description: "Sell what you grow in town to earn more, and put it into seed, buildings and animals. It's one purse across StackChips.",
    },
  },
];

export const STACKACRES_DESKTOP_TOUR_STEPS: DriveStep[] = [
  {
    ...STACKACRES_TOUR_STEPS[0],
    popover: {
      ...STACKACRES_TOUR_STEPS[0].popover,
      description: "Click to walk, talk or use a building. Follow Ray’s notes beside Map to grow your first crop.",
    },
  },
  {
    ...STACKACRES_TOUR_STEPS[1],
    popover: {
      title: "Your kit",
      description: "Click a tool or press its shortcut, then click the ground. Hand picks crops. Smart chooses a tool for each square.",
    },
  },
  STACKACRES_TOUR_STEPS[2],
];

export const STACKACRES_TOUR_LOOK = { popoverClass: "sa-tour", overlayColor: "#1a1525" };
