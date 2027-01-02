/** What the grocery's speaker says. */

import { MARKET_HOURS } from "./shifts";

export interface StoreState {
  hour: number;
  day: number;
  open: boolean;
  shoppers: number;
  impatient: number;
  delivered: boolean;
}

const GENERAL = [
  "Fresh produce is on the counter today.",
  "Please return your baskets to the front when you are done.",
  "Ask any of our staff if you cannot find something.",
  "Thank you for shopping with us.",
  "Mind the floor near the produce, please.",
  "Our shelves are freshly stocked.",
];

const QUIET = ["It is quiet in the shop. Come and see what is fresh.", "No queues at the registers right now."];

const BUSY = [
  "Registers are busy. Thank you for waiting.",
  "Extra hands to the registers, please.",
  "We are very busy. Thank you for your patience.",
];

const DELIVERY = ["A delivery has just arrived. New stock is going on the shelves.", "Fresh stock is arriving at the back."];

const MARKET_DAY = ["It is market day in the square. The stalls are out.", "Market day! The stalls in the square are open."];

const OPENING = ["Good morning, shoppers. We are open.", "We are now open. Welcome in."];

const CLOSING_SOON = ["The shop will be closing in half an hour.", "Half an hour until closing, shoppers."];

const LAST_CALL = ["The shop is now closing. Please take your shopping to the registers.", "Last call. Please head to the registers."];

const OWNER_IN = ["Staff notice. The owner is on the floor.", "Staff notice. The owner has come in. As you were.", "Good day to our owner, who has just walked in."];

export class StoreAnnouncer {
  private recent: string[] = [];
  private said = new Set<string>();

  constructor(
    private readonly random: () => number,
    private readonly hours: { opens: number; closes: number } = MARKET_HOURS,
  ) {}

  private pick(list: readonly string[]): string {
    const fresh = list.filter((line) => !this.recent.includes(line));
    const from = fresh.length > 0 ? fresh : list;
    const line = from[Math.floor(this.random() * from.length)];
    this.recent.push(line);
    while (this.recent.length > 6) this.recent.shift();
    return line;
  }

  private notice(state: StoreState): { key: string; lines: readonly string[] } | null {
    if (!state.open && state.shoppers === 0) return null;
    const { opens, closes } = this.hours;
    const day = Math.floor(state.day);
    const due = (key: string, lines: readonly string[]) => (this.said.has(`${day}:${key}`) ? null : { key: `${day}:${key}`, lines });
    if (state.hour >= opens && state.hour < opens + 0.5) return due("open", OPENING);
    if (state.hour >= closes - 0.5 && state.hour < closes - 0.25) return due("soon", CLOSING_SOON);
    if (state.hour >= closes - 0.1 && state.hour < closes + 0.5) return due("last", LAST_CALL);
    return null;
  }

  /**
   * It is only marked as said when `confirm` is called, so one that never reached the listener (they left before
   * it was spoken) goes out again.
   */
  due(state: StoreState): { text: string; confirm: () => void } | null {
    const notice = this.notice(state);
    if (!notice) return null;
    return { text: this.pick(notice.lines), confirm: () => this.said.add(notice.key) };
  }

  /** For the farmer who owns the shop, on walking in. `takings` is what the tills have taken since they were emptied. */
  ownerIn(takings: number): string {
    const hello = this.pick(OWNER_IN);
    return takings > 0 ? `${hello} The tills have taken ${Math.floor(takings).toLocaleString("en-US")} Gold since they were last emptied.` : hello;
  }

  next(state: StoreState): string | null {
    const timed = this.due(state);
    if (timed) {
      timed.confirm();
      return timed.text;
    }
    if (!state.open && state.shoppers === 0) return null;
    if (state.delivered) return this.pick(DELIVERY);
    if (state.impatient >= 2) return this.pick(BUSY);
    if (((Math.floor(state.day) % 7) + 7) % 7 === 6 && this.random() < 0.3) return this.pick(MARKET_DAY);
    if (state.shoppers <= 3) return this.pick([...QUIET, ...GENERAL]);
    return this.pick(GENERAL);
  }
}
