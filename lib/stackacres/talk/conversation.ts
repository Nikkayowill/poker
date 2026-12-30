/** One conversation with someone in town. */

import { CLOSE_FROM, FRIEND_FROM, visitsShown } from "../closeness";
import { TOWN_NEWS } from "./town";
import type { Line, Persona, TalkContext, Topic } from "./types";

interface Turn {
  line: string;
  replies: readonly Topic[];
  done: boolean;
}

const ASK_LABELS: Readonly<Record<Topic, string>> = {
  general: "How are you?",
  needs: "Need anything?",
  town: "What's new?",
  story: "Tell me about you",
  gift: "Got something for you",
  bye: "See you",
};

const MAX_TOPICS = 2;
const AWAY_DAYS = 4;
/** A farm day is 15 minutes, so this is a real day away from the game. */
const LONG_AWAY_DAYS = 96;
/** How often a friend greets the farmer as one, rather than the way they greet everybody. */
const FRIENDLY = 0.6;

const text = (line: Line) => (typeof line === "string" ? line : line.say);

export class Conversation {
  private readonly asked = new Set<Topic>();
  readonly said: string[] = [];

  constructor(
    private readonly persona: Persona,
    private readonly ctx: TalkContext,
    private readonly seen: readonly string[],
    private readonly random: () => number,
  ) {}

  label(topic: Topic): string {
    return this.persona.asks?.[topic] ?? ASK_LABELS[topic];
  }

  open(): Turn {
    let line = this.pick(this.greeting()) ?? "";
    const pressing = this.persona.needs.filter((need) => typeof need !== "string" && need.when && this.fits(need));
    if (pressing.length > 0 && this.visits > 0) {
      const need = this.pick(pressing);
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

  private greeting(): readonly Line[] {
    const { hello, friend } = this.persona;
    const { lastDay, day, points } = this.ctx;
    if (this.visits === 0) return hello.first;
    if (lastDay === day) return hello.again;
    const away = lastDay === null ? 0 : day - lastDay;
    const known = friend && points >= FRIEND_FROM ? friend : null;
    if (known && away >= LONG_AWAY_DAYS) return known.home;
    if (away >= AWAY_DAYS) return hello.away;
    if (!known || this.random() >= FRIENDLY) return hello.regular;
    return points >= CLOSE_FROM ? [...known.hello, ...known.close] : known.hello;
  }

  private bucket(topic: Exclude<Topic, "bye">): readonly Line[] {
    const { friend, general, needs, story, gift } = this.persona;
    switch (topic) {
      case "general":
        return general;
      case "needs":
        return needs;
      case "story":
        return friend && this.ctx.points >= FRIEND_FROM ? [...story, ...friend.story] : story;
      case "gift":
        return gift ?? [];
      case "town":
        return TOWN_NEWS;
    }
  }

  ask(topic: Topic): Turn {
    if (topic === "bye") return { line: this.pick(this.persona.bye) ?? "", replies: [], done: true };
    this.asked.add(topic);
    const line = this.pick(this.bucket(topic)) ?? this.pick(this.persona.general);
    if (line === null) return { line: this.pick(this.persona.bye) ?? this.persona.bye.map(text)[0], replies: [], done: true };
    return { line, replies: topic === "gift" ? [] : this.replies(), done: topic === "gift" };
  }

  private replies(): Topic[] {
    const order: Exclude<Topic, "bye">[] = ["needs", "general", "story", "town"];
    const open = order.filter((topic) => !this.asked.has(topic) && this.hasFresh(topic));
    if (this.canGift()) return [...open.slice(0, MAX_TOPICS - 1), "gift", "bye"];
    return [...open.slice(0, MAX_TOPICS), "bye"];
  }

  private canGift(): boolean {
    return this.persona.gift !== undefined && !this.asked.has("gift") && !this.ctx.giftedToday && this.ctx.wanted > 0;
  }

  private hasFresh(topic: Exclude<Topic, "bye">): boolean {
    return this.bucket(topic).some((line) => this.fits(line) && !this.said.includes(text(line)));
  }

  private fits(line: Line): boolean {
    if (typeof line === "string") return true;
    if (line.minTalks !== undefined && this.visits < line.minTalks) return false;
    return line.when ? line.when(this.ctx) : true;
  }

  private pick(bucket: readonly Line[]): string | null {
    const fitting = bucket.filter((line) => this.fits(line)).map(text).filter((line) => !this.said.includes(line));
    if (fitting.length === 0) return null;
    const fresh = fitting.filter((line) => !this.seen.includes(line));
    const pool = fresh.length > 0 ? fresh : [...fitting].sort((a, b) => this.seen.indexOf(a) - this.seen.indexOf(b)).slice(0, 1);
    const line = pool[Math.floor(this.random() * pool.length)];
    this.said.push(line);
    return line;
  }
}
