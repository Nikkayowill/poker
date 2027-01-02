/**
 * What a kitchen earns if its owner walks out now. It runs the till's own settlement forward, so what it promises is
 * what the server will pay.
 */
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "./clock";
import { restaurantTillPay, settleRestaurant, type RestaurantState } from "./restaurant";
import { SERVICE } from "./restaurant-shift";

export interface AwayForecast {
  /** Guests fed from here until the till fills. */
  guests: number;
  /** Farm time the last of them is fed, to the farm hour. Farm time runs at the speed of real time. */
  fedUntil: number;
  /** True when the food goes before the till fills, so from then on the crew only costs wages. */
  runsOut: boolean;
  /** What emptying the till pays at `fedUntil`, and once it is full. */
  payThen: number;
  payWhenFull: number;
}

export function awayForecast(state: RestaurantState): AwayForecast | null {
  const full = state.till.openedAt + SERVICE.tillDays * STACKACRES_DAY_MS;
  const from = state.shift.at;
  if (state.shift.employee || from >= full) return null;

  let last: RestaurantState = { ...state, shift: { ...state.shift, presentUntil: from } };
  const end = settleRestaurant(last, full);
  // A day at a time to the day the last guest is fed, then an hour at a time through it.
  for (const step of [STACKACRES_DAY_MS, STACKACRES_HOUR_MS]) {
    for (;;) {
      const next = settleRestaurant(last, Math.min(full, last.shift.at + step));
      // The second test ends the walk at the till's last day even if the two counts ever disagreed.
      if (next.shift.served === end.shift.served || next.shift.at >= full) break;
      last = next;
    }
  }
  if (end.shift.served > last.shift.served) last = settleRestaurant(last, Math.min(full, last.shift.at + STACKACRES_HOUR_MS));

  return {
    guests: end.shift.served - state.shift.served,
    fedUntil: last.shift.at,
    // Guests come every farm day, so a whole day without one means the food is gone.
    runsOut: full - last.shift.at > STACKACRES_DAY_MS,
    payThen: restaurantTillPay(last.till),
    payWhenFull: restaurantTillPay(end.till),
  };
}

/** "about 40 real minutes", so nobody reads it as the farm's faster clock. */
export function realWait(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `about ${minutes} real ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} real ${hours === 1 ? "hour" : "hours"}`;
}
