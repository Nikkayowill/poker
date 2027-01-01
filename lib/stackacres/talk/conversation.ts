/** One conversation with someone in town. */

import { CLOSE_FROM, FRIEND_FROM, LONG_AWAY_DAYS, visitsShown } from "../closeness";
import type { InstitutionId } from "../institutions";
import { gatheringNow } from "../gatherings";
import { TOWN_NEWS } from "./town";
import { farmFills } from "./farm-known";
import { soldWord } from "./sold";
import { bookPages } from "./town-book";
import { MATTER_STEPS, matterDue, type MatterSoFar } from "./matter";
import { lineKey } from "./memory";
import { giftWords } from "./gift-words";
import type { Line, Persona, Reply, Scene, TalkContext, Topic } from "./types";

interface Turn {
  line: string;
  replies: readonly Reply[];
  done: boolean;
  /** The last line of a chapter was just said. */
  told?: boolean;
}

const ASK_LABELS: Readonly<Record<Topic, string>> = {
  general: "How are you?",
  needs: "Need anything?",
  town: "What's new?",
  story: "Tell me about you",
  book: "Read me the book",
  gift: "Got something for you",
  bye: "See you",
};

const MAX_TOPICS = 2;
const AWAY_DAYS = 4;
/** Days talked before somebody who can't be a friend counts the farmer as a regular. */
const KNOWN_FROM = 10;
/** How often a friend greets the farmer as one, rather than the way they greet everybody. */
const FRIENDLY = 0.6;
/** A loved gift is brought up in the week after it, and the first gift of all between one week and three. Past that
 *  it is old news, which also keeps a new phone from bringing up every gift there ever was. */
const LOVED_DAYS = [1, 7] as const;
const FIRST_DAYS = [7, 21] as const;
/** How long a repair stays fresh enough to thank the farmer for. */
const REPAIR_THANKS_DAYS = 7;
const ROUNDS = ["the first repairs", "the second round of repairs", "the last of the repairs"] as const;
const within = (days: number, [from, to]: readonly [number, number]) => days >= from && days <= to;

const text = (line: Line) => (typeof line === "string" ? line : line.say);

export class Conversation {
  private readonly asked = new Set<Topic>();
  readonly said: string[] = [];
  /** How far the matter in their life has got, counting what was told just now. */
  matter: MatterSoFar;
  private readonly seen = new Map<string, number>();
  /** The next beat of the scene, or null once it is over or when there is none. */
  private beat: number | null = null;

  constructor(
    private readonly persona: Persona,
    private readonly ctx: TalkContext,
    seen: readonly string[],
    private readonly random: () => number,
    private readonly scene: Scene | null = null,
  ) {
    seen.forEach((line, index) => this.seen.set(lineKey(line), index));
    this.matter = ctx.matter;
    if (scene) this.beat = 0;
  }

  label(topic: Reply): string {
    if (topic === "scene" || topic === "scene-second") {
      if (!this.scene || !this.beat) return this.scene?.ask ?? "";
      return this.scene.beats[this.beat - 1].replies?.[topic === "scene" ? 0 : 1]?.label ?? "";
    }
    if (topic === "advise" || topic === "advise-second") return this.persona.matter?.advice[topic === "advise" ? 0 : 1].label ?? "";
    if (topic === "book" && this.reading) return "Read on";
    return this.persona.asks?.[topic] ?? ASK_LABELS[topic];
  }

  open(): Turn {
    if (this.scene) return { line: this.say(this.scene.opens), replies: ["scene", "bye"], done: false };
    const { visit, gatherings } = this.persona;
    const gathering = gatheringNow(this.ctx.day, this.ctx.hour, this.ctx.rainy);
    const there = gathering ? gatherings?.[gathering.id] : undefined;
    if (there && !this.heard(there)) return { line: this.say(there), replies: this.replies(), done: false };
    if (this.ctx.visiting && visit) {
      const line = this.ctx.lastDay === this.ctx.day
        ? this.pick(visit.hello, true) ?? this.revisit()
        : this.pick(visit.hello);
      return { line: line ?? this.say(visit.call), replies: this.replies(), done: false };
    }
    const thanks = this.repairThanks();
    if (thanks) return { line: this.say(thanks), replies: this.replies(), done: false };
    const recalled = this.recall();
    if (recalled) return { line: this.say(recalled), replies: this.replies(), done: false };
    const news = this.ownNews();
    if (news) return news;
    let line = this.greeting() ?? "";
    const pressing = this.persona.needs.filter((need) => typeof need !== "string" && need.when);
    // Somebody welcoming the farmer home doesn't ask for anything in the same breath.
    if (pressing.length > 0 && this.visits > 0 && this.away < LONG_AWAY_DAYS) {
      // Once heard, a standing request is still available through the needs question.
      const need = this.pick(pressing, true);
      if (need) {
        line = `${line} ${need}`;
        this.asked.add("needs");
      }
    }
    return { line, replies: this.replies(), done: false };
  }

  /** Talks are remembered on this device and gifts on the server, so a friend is still a friend on a new phone. */
  private get visits(): number {
    return Math.max(this.ctx.talks, visitsShown(this.ctx.points));
  }

  private get away(): number {
    return this.ctx.lastDay === null ? 0 : this.ctx.day - this.ctx.lastDay;
  }

  /** After the short return greetings, let them carry on with something of their own. */
  private revisit(): string | null {
    const { hello, general } = this.persona;
    return this.pick(hello.again, true) ?? this.pick([...hello.again, ...general]);
  }

  private greeting(): string | null {
    const { hello, friend } = this.persona;
    const { lastDay, day, points } = this.ctx;
    const { away } = this;
    if (this.visits === 0) return this.pick(hello.first);
    if (lastDay === day) return this.revisit();
    const known = friend && points >= FRIEND_FROM ? friend : null;
    if (known && away >= LONG_AWAY_DAYS) return this.pick(known.home);
    // Even an hour between visits is four farm days. A friend still knows the farmer.
    const familiar = known ? (points >= CLOSE_FROM ? [...known.hello, ...known.close] : known.hello) : null;
    if (familiar && away >= AWAY_DAYS) return this.pick(familiar);
    const regular = this.persona.known && this.ctx.talks >= KNOWN_FROM ? this.persona.known : null;
    if (regular && away >= LONG_AWAY_DAYS) return this.pick([regular.home]);
    if (away >= AWAY_DAYS) return this.pick(hello.away);
    const personal = regular?.hello ?? familiar;
    if (!personal) return this.pick(hello.regular);
    const preferred = this.random() < FRIENDLY ? personal : hello.regular;
    return this.pick(preferred, true) ?? this.pick([...personal, ...hello.regular]);
  }

  private heard(line: string): boolean {
    return this.seen.has(lineKey(line));
  }

  /** Each round of repairs reads differently, so the second is thanked for as well as the first. */
  private repairThanks(): string | null {
    const { repairs } = this.persona;
    if (!repairs || this.visits === 0) return null;
    for (const id of Object.keys(repairs) as InstitutionId[]) {
      const days = this.ctx.repaired[id];
      const round = ROUNDS[this.ctx.revival[id] - 1];
      if (days === null || days > REPAIR_THANKS_DAYS || !round) continue;
      const line = repairs[id]!.replace("{round}", round);
      if (!this.heard(line)) return line;
    }
    return null;
  }

  /** The next of the matter in their life. The question waits until it is answered. */
  private ownNews(): Turn | null {
    const { matter } = this.persona;
    const due = matter ? matterDue(matter, this.ctx, this.ctx.day) : null;
    if (!due) return null;
    if (due.asks) return { line: this.say(due.say), replies: ["advise", "advise-second", "bye"], done: false };
    this.matter = { ...this.matter, told: this.matter.told + 1 };
    return { line: this.say(due.say), replies: this.replies(), done: false };
  }

  private advise(which: 0 | 1): Turn {
    this.matter = { told: this.matter.told + 1, advice: which };
    return { line: this.say(this.persona.matter!.advice[which].answer), replies: this.replies(), done: false };
  }

  /** A gift is brought up once, on a later day. After that these words have been heard. */
  private recall(): string | null {
    const { recalls } = this.persona;
    const { loved, firstGift, lastDay, day } = this.ctx;
    if (!recalls || lastDay === day) return null;
    if (this.away >= LONG_AWAY_DAYS) return null;
    const lines = [
      loved && within(loved.daysAgo, LOVED_DAYS) ? recalls.loved.replace("{gift}", giftWords(loved.item)) : null,
      firstGift && within(firstGift.daysAgo, FIRST_DAYS) ? recalls.first.replace("{gift}", giftWords(firstGift.item)) : null,
    ];
    return lines.find((line) => line !== null && !this.heard(line)) ?? null;
  }

  private say(line: string): string {
    this.said.push(line);
    return line;
  }

  private tell(second: boolean): Turn {
    const { beats } = this.scene!;
    const at = this.beat!;
    const answer = at > 0 ? beats[at - 1].replies?.[second ? 1 : 0]?.answer : undefined;
    const { say, replies } = beats[at];
    const line = this.say(answer ? `${answer} ${say}` : say);
    if (!replies) {
      this.beat = null;
      return { line, replies: this.replies(), done: false, told: true };
    }
    this.beat = at + 1;
    return { line, replies: replies.length > 1 ? ["scene", "scene-second"] : ["scene"], done: false };
  }

  private settledMatter(): readonly Line[] {
    const { matter } = this.persona;
    const { told, advice } = this.ctx.matter;
    return matter && advice !== null && told >= MATTER_STEPS ? [matter.advice[advice].since] : [];
  }

  private bucket(topic: Exclude<Topic, "bye">): readonly Line[] {
    const { friend, general, needs, story, gift } = this.persona;
    switch (topic) {
      case "general":
        return [...general, ...this.settledMatter()];
      case "needs":
        return needs;
      case "story":
        return friend && this.ctx.points >= FRIEND_FROM ? [...story, ...friend.story] : story;
      case "gift":
        return gift ?? [];
      case "town":
        return TOWN_NEWS;
      case "book":
        return this.persona.book ? bookPages(this.ctx) : [];
    }
  }

  ask(topic: Reply): Turn {
    if (topic === "scene" || topic === "scene-second") return this.tell(topic === "scene-second");
    if (topic === "advise" || topic === "advise-second") return this.advise(topic === "advise" ? 0 : 1);
    if (topic === "bye") return { line: this.pick(this.persona.bye) ?? "", replies: [], done: true };
    if (topic === "book") return this.read();
    this.asked.add(topic);
    const line = this.pick(this.bucket(topic)) ?? this.pick(this.persona.general);
    if (line === null) return { line: this.pick(this.persona.bye) ?? this.persona.bye.map(text)[0], replies: [], done: true };
    return { line, replies: topic === "gift" ? [] : this.replies(), done: topic === "gift" };
  }

  private reading = false;

  /** The book is read in order, a page at a time, from wherever the farmer last got to. It can be asked for again. */
  private read(): Turn {
    const pages = bookPages(this.ctx).filter((page) => !this.said.includes(page));
    const page = pages.find((each) => !this.heard(each)) ?? pages[0];
    this.reading = true;
    return { line: this.say(page ?? this.persona.bye.map(text)[0]), replies: this.replies(), done: false };
  }

  private replies(): Topic[] {
    // The book comes first only while it holds a page the farmer hasn't heard, so it never crowds out the rest.
    const pages = this.persona.book ? bookPages(this.ctx).filter((page) => !this.said.includes(page)) : [];
    // Bring less recently discussed topics into the two visible slots on the next visit.
    const rest = (["needs", "general", "story", "town"] as const).flatMap((topic) => {
      if (this.asked.has(topic)) return [];
      const lines = this.available(this.bucket(topic));
      if (!lines.length) return [];
      return [{ topic, last: Math.max(...lines.map((line) => this.recency(line))) }];
    });
    const open: Topic[] = rest.sort((a, b) => a.last - b.last).map(({ topic }) => topic);
    if (pages.some((page) => !this.heard(page))) open.unshift("book");
    else if (pages.length) open.push("book");
    if (this.canGift()) return [...open.slice(0, MAX_TOPICS - 1), "gift", "bye"];
    return [...open.slice(0, MAX_TOPICS), "bye"];
  }

  private canGift(): boolean {
    return this.persona.gift !== undefined && !this.asked.has("gift") && !this.ctx.giftedToday && this.ctx.wanted > 0;
  }

  private fits(line: Line): boolean {
    if (typeof line === "string") return true;
    if (line.minTalks !== undefined && this.visits < line.minTalks) return false;
    return line.when ? line.when(this.ctx) : true;
  }

  /** The line as it would be said, with the farm's own names and numbers in it. Null when the farm can't supply one. */
  private worded(line: Line): string | null {
    return farmFills(text(line), this.ctx.farm, this.ctx.day, soldWord(this.ctx.sold, this.ctx.day));
  }

  private available(bucket: readonly Line[]): string[] {
    const lines = new Set<string>();
    for (const line of bucket) {
      if (!this.fits(line)) continue;
      const words = this.worded(line);
      if (words !== null && !this.said.includes(words)) lines.add(words);
    }
    return [...lines];
  }

  private recency(line: string): number {
    return this.seen.get(lineKey(line)) ?? -1;
  }

  private pick(bucket: readonly Line[], freshOnly = false): string | null {
    const fitting = this.available(bucket);
    if (!fitting.length) return null;
    const fresh = fitting.filter((line) => !this.heard(line));
    if (!fresh.length && freshOnly) return null;
    // Always taking the oldest replays the first shuffle forever. Vary the oldest third
    // while keeping the most recent lines out of the draw, even in small pools.
    const pool = fresh.length ? fresh : fitting.sort((a, b) => this.recency(a) - this.recency(b)).slice(0, Math.ceil(fitting.length / 3));
    return this.say(pool[Math.floor(this.random() * pool.length)]);
  }
}
