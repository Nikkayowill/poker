/**
 * The town's four gatherings, one on the last day of each season: for a few hours everyone who lives here is in
 * the square together. Nothing is earned by coming, and nothing lost by missing one.
 */

const YEAR_DAYS = 56;
const SEASON_DAYS = 14;

export type GatheringId = "planting" | "river" | "harvest" | "longnight";

export interface Gathering {
  id: GatheringId;
  /** As it reads in the middle of a sentence. */
  name: string;
  /** Day of the farm year, from 0. Each is the last day of its season, which is always a market day. */
  day: number;
  /** Farm hours it runs between. */
  from: number;
  to: number;
  /** What anyone might tell the farmer the day before, on the day before it starts, and if rain has put it off. */
  news: { before: string; today: string; rained: string };
  /** Who calls the farmer in when they walk up, and what they call. */
  welcome: { host: string; line: string };
  /** What people there say to each other. */
  open: readonly string[];
  reply: readonly string[];
}

const lastDayOf = (season: number) => season * SEASON_DAYS + SEASON_DAYS - 1;

export const GATHERINGS: readonly Gathering[] = [
  {
    id: "planting",
    name: "the planting supper",
    day: lastDayOf(0),
    from: 17,
    to: 21,
    news: {
      before: "Planting supper in the square tomorrow evening. Bring an appetite.",
      today: "Planting supper in the square tonight, from five. The whole town comes.",
      rained: "Rain's put off the planting supper. Good for the seed, at least.",
    },
    welcome: { host: "luis", line: "Ah, there you are! Make room, everyone. The farmer eats with us." },
    open: ["Got your seeds?", "First greens of the year.", "Smell that? Spring.", "What are you putting in?", "Frost's done, I reckon.", "Swap you beans for peas."],
    reply: ["Beans. Always beans.", "About time, too.", "Don't jinx it.", "Done. Shake on it.", "More than I've room for.", "Same as last year, and proud of it."],
  },
  {
    id: "river",
    name: "river day",
    day: lastDayOf(1),
    from: 11,
    to: 15,
    news: {
      before: "River day tomorrow. The whole town goes down by the water at eleven.",
      today: "It's river day. Everyone's down by the water from eleven.",
      rained: "Rain on river day. They've called it off till next summer.",
    },
    welcome: { host: "jonah", line: "Hey! Farmer's here! C'mon, get your feet in, the water's fine!" },
    open: ["Feet in?", "Who's winning the boats?", "Hot enough for you?", "Fish is nearly done.", "Mind the splashers.", "Best day of the summer."],
    reply: ["Up to the knees.", "The little red one.", "Don't start.", "I can smell it from here.", "Too late. I'm soaked.", "Every year."],
  },
  {
    id: "harvest",
    name: "the harvest supper",
    day: lastDayOf(2),
    from: 17,
    to: 21,
    news: {
      before: "Harvest supper in the square tomorrow evening. The whole town sits down together.",
      today: "Harvest supper in the square tonight, from five. Bring nothing but yourself.",
      rained: "Rain's put off the harvest supper. It'll keep till next year.",
    },
    welcome: { host: "maya", line: "THE FARMER! Budge up, everyone! Somebody cut them some bread!" },
    open: ["Whole town at one table.", "Pass that down, would you?", "Best supper of the year.", "Who made the pie?", "Save me a place by the bread.", "Look at all of us."],
    reply: ["Same as every year. Thank goodness.", "There's more at the far end.", "I've eaten for three.", "I'm not saying. Have another slice.", "Sit. There's room.", "Good harvest, this one."],
  },
  {
    id: "longnight",
    name: "the Long Night",
    day: lastDayOf(3),
    from: 17.5,
    to: 21.5,
    news: {
      before: "Tomorrow's the Long Night. The town stays up in the square to see the winter out.",
      today: "It's the Long Night. Everyone's in the square from half past five.",
      rained: "Too wet for the Long Night. Winter can see itself out this year.",
    },
    welcome: { host: "uma", line: "Come in by the fire, my friend. We kept a place for you." },
    open: ["Cold enough?", "Not long till spring now.", "Pass the kettle.", "Who's still awake?", "Look at that sky.", "Another winter done."],
    reply: ["I can't feel my feet.", "I'll believe it when I see it.", "Mind, it's hot.", "All of us. That's the point.", "Clear as glass.", "And we're all still here."],
  },
];

const dayOfYear = (day: number) => ((Math.floor(day) % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS;

/** Farm days until this gathering next comes round. Zero on its day. */
export function daysUntil(gathering: Gathering, day: number): number {
  return (gathering.day - dayOfYear(day) + YEAR_DAYS) % YEAR_DAYS;
}

/** The gathering whose day this is, whatever the hour or the weather. */
export function gatheringOnDay(day: number): Gathering | null {
  const today = dayOfYear(day);
  return GATHERINGS.find((gathering) => gathering.day === today) ?? null;
}

/** The gathering that is on right now. Rain puts one off until next year. */
export function gatheringNow(day: number, hour: number, rainy: boolean): Gathering | null {
  const gathering = rainy ? null : gatheringOnDay(day);
  return gathering && hour >= gathering.from && hour < gathering.to ? gathering : null;
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One line for the forecast: the gathering that is on, coming today or tomorrow, or the next one and how far off.
 * `clock` words an hour, as the farm's clock does.
 */
export function gatheringNotice(day: number, hour: number, rain: { today: boolean; tomorrow: boolean }, clock: (hour: number) => string): string {
  const today = gatheringOnDay(day);
  if (today && rain.today) return `${sentence(today.name)} is rained off. It comes round again next year.`;
  if (today && hour < today.from) return `Today: ${today.name}, in the square from ${clock(today.from)}.`;
  if (today && hour < today.to) return `On now: ${today.name}, in the square until ${clock(today.to)}.`;
  const next = [...GATHERINGS].map((gathering) => ({ gathering, in: daysUntil(gathering, day) || 56 })).sort((a, b) => a.in - b.in)[0];
  if (next.in === 1) return `Tomorrow: ${next.gathering.name}, in the square from ${clock(next.gathering.from)}${rain.tomorrow ? ", unless the rain puts it off" : ""}.`;
  return `Next gathering: ${next.gathering.name}, in ${next.in} days.`;
}

