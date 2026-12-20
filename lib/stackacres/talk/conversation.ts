/**
 * One conversation with someone in town. They open with a hello that fits (first meeting, a regular visit, back
 * again, or after a while away), and often what they need from the farmer if it fits the moment. Then he picks
 * what to bring up, and they answer from that bucket: everyday talk, their needs, town news, their story, or
 * a gift. Nobody repeats a line they said lately (`seen`, kept between visits by ./memory.ts).
 *
 * Pure apart from `random`: the farm screen hands it the moment and keeps what it said.
 */

import { TOWN_NEWS } from "./town";
import type { Line, Persona, TalkContext, Topic } from "./types";

export interface Turn {
  line: string;
  /** What the farmer can say next. Empty once they have said goodbye. */
  replies: readonly Topic[];
  done: boolean;
}

/** The plain wording of each reply, when the person has none of their own. */
export const ASK_LABELS: Readonly<Record<Topic, string>> = {
  general: "How are you?",
  needs: "Need anything?",
  town: "What's new?",
  story: "Tell me about you",
  gift: "Got something for you",
  bye: "See you",
};

/** Topics offered besides goodbye, at most. Keeps the strip short. */
const MAX_TOPICS = 2;

const text = (line: Line) => (typeof line === "string" ? line : line.say);

export class Conversation {
  private readonly asked = new Set<Topic>();
  /** Every line said in this conversation, newest last. */
  readonly said: string[] = [];

  constructor(
    private readonly persona: Persona,
    private readonly ctx: TalkContext,
    private readonly seen: readonly string[],
    private readonly random: () => number,
  ) {}

  /** The label for a reply, in the person's own wording where they have one. */
  label(topic: Topic): string {
    return this.persona.asks?.[topic] ?? ASK_LABELS[topic];
  }

  open(): Turn {
    const { hello } = this.persona;
    const { talks, lastDay, day } = this.ctx;
    const greeting =
      talks === 0 ? hello.first : lastDay === day ? hello.again : lastDay !== null && day - lastDay >= 4 ? hello.away : hello.regular;
    let line = this.pick(greeting) ?? "";
    // What they need, when something about the moment calls for it: he is carrying it, or the town is ready.
    const pressing = this.persona.needs.filter((need) => typeof need !== "string" && need.when && this.fits(need));
    if (pressing.length > 0 && talks > 0) {
      const need = this.pick(pressing);
      if (need) {
        line = `${line} ${need}`;
        this.asked.add("needs");
      }
    }
    return { line, replies: this.replies(), done: false };
  }

  ask(topic: Topic): Turn {
    if (topic === "bye") return { line: this.pick(this.persona.bye) ?? "", replies: [], done: true };
    this.asked.add(topic);
    const bucket =
      topic === "general"
        ? this.persona.general
        : topic === "needs"
          ? this.persona.needs
          : topic === "story"
            ? this.persona.story
            : topic === "gift"
              ? this.persona.gift
              : // Town news first, and their own everyday talk when there is no news they haven't said.
                TOWN_NEWS;
    const line = this.pick(bucket) ?? this.pick(this.persona.general);
    // Nothing left to say about it: they wrap up instead of showing a blank card.
    if (line === null) return { line: this.pick(this.persona.bye) ?? this.persona.bye.map(text)[0], replies: [], done: true };
    return { line, replies: topic === "gift" ? [] : this.replies(), done: topic === "gift" };
  }

  /** What he can bring up next: what hasn't come up yet, a gift when he carries something they like, goodbye. */
  private replies(): Topic[] {
    const order: Topic[] = ["needs", "general", "story", "town"];
    const open = order.filter((topic) => !this.asked.has(topic) && this.hasFresh(topic));
    // Something they'd like in his bag takes one of the two spots.
    if (this.canGift()) return [...open.slice(0, MAX_TOPICS - 1), "gift", "bye"];
    return [...open.slice(0, MAX_TOPICS), "bye"];
  }

  private canGift(): boolean {
    return !this.asked.has("gift") && !this.ctx.giftedToday && this.ctx.wanted > 0;
  }

  private hasFresh(topic: Topic): boolean {
    const bucket = topic === "general" ? this.persona.general : topic === "needs" ? this.persona.needs : topic === "story" ? this.persona.story : TOWN_NEWS;
    return bucket.some((line) => this.fits(line) && !this.said.includes(text(line)));
  }

  private fits(line: Line): boolean {
    if (typeof line === "string") return true;
    if (line.minTalks !== undefined && this.ctx.talks < line.minTalks) return false;
    return line.when ? line.when(this.ctx) : true;
  }

  /** A line from `bucket` that fits the moment and hasn't been said lately, or the one said longest ago. */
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
