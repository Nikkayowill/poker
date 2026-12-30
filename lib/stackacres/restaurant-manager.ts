import type { RestaurantStatus } from "./restaurant";

/** The manager who meets the farmer before a kitchen shift. */
export const RESTAURANT_MANAGER = "marlowe" as const;
export const RESTAURANT_MANAGER_NAME = "Marlowe, manager";

interface RestaurantManagerContext {
  status: RestaurantStatus;
  staffCount: number;
  hasOpenOrders: boolean;
  employeeShift: boolean;
  /** An owner's business since the till was last emptied. Left out on a paid shift. */
  business?: { served: number; lost: number; pay: number; why?: string | null; warning?: string | null };
  /** The farmer owns this room. */
  owner?: boolean;
  /** How many times he has greeted this farmer before. He introduces himself once. */
  visits?: number;
  /** What the till is holding for the owner, in Gold. */
  tillPay?: number;
  /** The farmer bought the Market from him. */
  ownsMarket?: boolean;
}

/** A paid worker or an owner covering an otherwise understaffed kitchen may take a station. */
export function managerCanWork(context: RestaurantManagerContext): boolean {
  return context.employeeShift || Boolean(context.status.fix?.includes("Work the kitchen yourself"));
}

const FIX_LABELS: Readonly<Record<NonNullable<RestaurantStatus["where"]>, string>> = {
  arrange: "Arrange the room",
  menu: "Set the menu",
  fridge: "Stock the fridge",
  hiring: "See who's hiring",
};

/** What the owner is offered while the room can't open. Null once there is work to take on. */
export function managerFixLabel(context: RestaurantManagerContext): string | null {
  return context.status.fix && context.status.where && !managerCanWork(context) ? FIX_LABELS[context.status.where] : null;
}

/** What the staff did while the owner was out, or null when nobody came in. */
function businessReport({ business }: RestaurantManagerContext): string | null {
  if (!business || business.served + business.lost === 0) return null;
  const { served, lost, pay, why } = business;
  const guests = `${served} ${served === 1 ? "guest" : "guests"} served`;
  const left = lost > 0 ? `, and ${lost} left without eating` : "";
  return `Since you last emptied the till: ${guests}${left}.${lost > 0 && why ? ` ${why}` : ""}${pay > 0 ? ` There is ${pay.toLocaleString("en-US")} Gold in it.` : ""}`;
}

/** What he says to the owner of a room that is ready to serve. Every figure in it is the till's own. */
function ownerGreeting(context: RestaurantManagerContext): string {
  const visits = context.visits ?? 0;
  if (visits === 0) return "Welcome in. I am Marlowe. I manage the room and you own it, which is the right way round.";
  const till = context.tillPay ?? 0;
  const room = context.hasOpenOrders
    ? "Orders are on the pass and the room is covered. Step in if you like. It is your kitchen."
    : till > 0
      ? `The till is holding ${till.toLocaleString("en-US")} Gold for you. The room is covered, so the stove is yours only if you want it.`
      : "Quiet so far, and nothing in the till yet. It will come.";
  // Now and then, from the man who sold it.
  const market = context.ownsMarket && visits % 3 === 2 ? " The Market looks better in your hands than it did in mine. Don't tell my guards I said so." : "";
  return `Good to see you. ${room}${market}`;
}

export function managerGreeting(context: RestaurantManagerContext): string {
  const report = businessReport(context);
  if (report) {
    const next = managerCanWork(context) ? "Nobody is on the stove, so take the next order yourself."
      : context.status.fix ? `We can't open again yet. ${context.status.fix}` : context.business?.warning;
    return ["Welcome back.", report, next].filter(Boolean).join(" ");
  }
  const met = (context.visits ?? 0) > 0;
  const intro = met ? "" : " I am Marlowe, the manager.";
  if (context.status.fix && !managerCanWork(context)) {
    return context.owner && met ? `We can't open yet. ${context.status.fix}` : `Welcome in.${intro} We can't open yet. ${context.status.fix}`;
  }
  if (managerCanWork(context)) {
    return context.owner && !context.employeeShift
      ? `Good, you're here.${intro} Nobody is on the stove, so it is you. Take the next order to the station it calls for.`
      : `Welcome to the shift.${intro} Take the next order to the station it calls for.`;
  }
  if (context.owner) return ownerGreeting(context);
  if (context.hasOpenOrders) return "There is a live order waiting in the kitchen. Check in with me before you take the next station.";
  if (context.staffCount === 0) return `You made it in.${intro} Nobody is covering the kitchen yet, so I need a pair of hands.`;
  return met ? "Good to see you again. Check in with me before you take a station." : "Good to see you. I am Marlowe, the manager. Check in with me before you take a station.";
}

export function managerShiftOffer(context: RestaurantManagerContext): string {
  if (context.status.fix && !managerCanWork(context)) return `Not yet. ${context.status.fix}`;
  return context.hasOpenOrders
    ? "You are on the floor. Take the order to the station it calls for, and keep an eye on the pass."
    : "You are on the floor. Start at the prep board when the next ticket arrives, and I will keep the room moving.";
}
