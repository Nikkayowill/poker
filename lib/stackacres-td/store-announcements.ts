/**
 * What the grocery's speaker says. Each announcement answers something that is true in the shop right now
 * (it has just opened, a delivery landed, the queues are long, it is nearly closing time) and otherwise
 * falls back to a general notice. Pure and seedable, tested without Phaser (store-announcements.test.ts).
 */

export interface StoreState {
  /** Hour of the day, 0 to 24. */
  hour: number;
  /** The farm's day number, for market day. */
  day: number;
  open: boolean;
  /** Shoppers in the shop, and how many of them have been kept waiting long enough to grow impatient. */
  shoppers: number;
  impatient: number;
  /** A delivery landed since the last announcement. */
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

/** How the shop's hours were reached, so the opening and closing notices go out once a day. */
export class StoreAnnouncer {
  private recent: string[] = [];
  private said = new Set<string>();

  constructor(
    private readonly random: () => number,
    private readonly hours: { opens: number; closes: number } = { opens: 7, closes: 21 },
  ) {}

  private pick(list: readonly string[]): string {
    const fresh = list.filter((line) => !this.recent.includes(line));
    const from = fresh.length > 0 ? fresh : list;
    const line = from[Math.floor(this.random() * from.length)];
    this.recent.push(line);
    while (this.recent.length > 6) this.recent.shift();
    return line;
  }

  /** The notice tied to the clock that is due, if any: opening, closing soon, last call, each once a day. */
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
   * The clock-driven notice that is due, if any. It is only marked as said when `confirm` is called, so one
   * that never reached the listener (they left before it was spoken) goes out again.
   */
  due(state: StoreState): { text: string; confirm: () => void } | null {
    const notice = this.notice(state);
    if (!notice) return null;
    return { text: this.pick(notice.lines), confirm: () => this.said.add(notice.key) };
  }

  /** What to say now, or null when the shop is shut and nobody is in it. The most specific thing that applies wins. */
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
