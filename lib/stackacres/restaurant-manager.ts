import type { RestaurantStatus } from "./restaurant";

/** The manager who meets the farmer before a kitchen shift. */
export const RESTAURANT_MANAGER = "marlowe" as const;
export const RESTAURANT_MANAGER_NAME = "Marlowe, manager";

export interface RestaurantManagerContext {
  hour: number;
  status: RestaurantStatus;
  staffCount: number;
  hasOpenOrders: boolean;
  employeeShift: boolean;
}

/** A paid worker or an owner covering an otherwise understaffed kitchen may take a station. */
export function managerCanWork(context: RestaurantManagerContext): boolean {
  return context.employeeShift || Boolean(context.status.fix?.includes("Work the kitchen yourself"));
}

export function managerGreeting(context: RestaurantManagerContext): string {
  const time = context.hour < 14 ? "lunch" : "dinner";
  if (context.status.fix && !managerCanWork(context)) return `Welcome in. I am Marlowe, the manager. Before we open the ${time} room, ${context.status.fix.toLowerCase()}`;
  if (managerCanWork(context)) return "Welcome to the shift. I am Marlowe, the manager. Take the next order to the station it calls for.";
  if (context.hasOpenOrders) return "There is a live order waiting in the kitchen. Check in with me before you take the next station.";
  if (context.staffCount === 0) return "You made it in. I am Marlowe, the manager. Nobody is covering the kitchen yet, so I need a pair of hands.";
  return "Good to see you. I am Marlowe, the manager. Check in with me before you take a station.";
}

export function managerShiftOffer(context: RestaurantManagerContext): string {
  if (context.status.fix && !managerCanWork(context)) return `Not yet. ${context.status.fix}`;
  return context.hasOpenOrders
    ? "You are on the floor. Take the order to the station it calls for, and keep an eye on the pass."
    : "You are on the floor. Start at the prep board when the next ticket arrives, and I will keep the room moving.";
}

export function managerNeedsLine(context: RestaurantManagerContext): string {
  if (context.status.fix) return context.status.fix;
  return context.staffCount === 0
    ? "For now, I need you to cover the kitchen. We can talk hires after the room earns its first till."
    : "The room needs patience, a clean pass and someone who notices when a guest has been waiting too long.";
}
