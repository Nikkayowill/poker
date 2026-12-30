/**
 * Friendships between townspeople: pairs with something of their own to say to each other. A pair has a different
 * exchange each real day, taken in turn, and follows the stories the farmer has heard, so the town has a life the
 * farmer walks in on.
 */

/**
 * One real day of farm days: how long a pair keeps to one exchange before the next. The farm's day count runs from
 * a fixed date and not from when a farm began, so the run is gone round in turn and never used up.
 */
export const PAIR_STEP_DAYS = 96;

type Exchange = readonly (readonly ["a" | "b", string])[];

interface PairStory {
  a: string;
  b: string;
  /** Gone round in order, one for each step of days. */
  run: readonly Exchange[];
  /** Said as well, once this much of someone's own story has settled. */
  later?: readonly { who: string; chapter: number; say: Exchange }[];
}

export const PAIR_STORIES: readonly PairStory[] = [
  {
    a: "maya",
    b: "elsie",
    run: [
      [["a", "Elsie! Taste this. Be cruel."], ["b", "It needs four more minutes."], ["a", "FOUR! She's right. She's always right."]],
      [["b", "Your oven runs hot on the left."], ["a", "How did you know?!"], ["b", "The left rolls are darker. I counted."]],
      [["a", "I saved you the end of the loaf."], ["b", "The end is the best part."], ["a", "This is why we are friends."]],
      [["b", "Biscuit sat on your flour sack."], ["a", "Then it is her flour sack now."], ["b", "That's what I told her."]],
    ],
    later: [
      { who: "elsie", chapter: 3, say: [["a", "You locked up at four? I never heard you."], ["b", "I'm quiet. The dough likes it."]] },
      { who: "elsie", chapter: 4, say: [["a", "Your card is crooked."], ["b", "I like it crooked."], ["a", "Then it is perfect!"]] },
    ],
  },
  {
    a: "luis",
    b: "uma",
    run: [
      [["a", "Your radishes want thinning, Umar."], ["b", "I cannot bring myself to choose."], ["a", "I'll choose. You look away."]],
      [["b", "The well was dug before the church."], ["a", "And the beds?"], ["b", "Older still. Somebody always grew here."]],
      [["a", "I brought you seed. Spinach."], ["b", "You always have seed."], ["a", "A pocket is a small garden."]],
      [["b", "Tea, when you are done?"], ["a", "When the beans are tied."], ["b", "The kettle will wait. It is patient too."]],
    ],
    later: [{ who: "luis", chapter: 4, say: [["b", "How is the lemon tree?"], ["a", "Shh. Not so loud. She is shy."]] }],
  },
  {
    a: "vince",
    b: "dev",
    run: [
      [["a", "Your stove pipe's a disgrace, Dev."], ["b", "It has served since before you shaved."], ["a", "That's the problem."]],
      [["b", "You check that alarm every week."], ["a", "Every week."], ["b", "Good man. Carry on."]],
      [["a", "Remember that tractor?"], ["b", "It ran."], ["a", "It ran into the pond."], ["b", "It ran."]],
      [["b", "Sit. You hover."], ["a", "I'm on call."], ["b", "Then hover sitting down."]],
    ],
    later: [{ who: "vince", chapter: 4, say: [["b", "You look rested."], ["a", "Slept till seven."], ["b", "Disgraceful. Well done."]] }],
  },
  {
    a: "gemma",
    b: "pablo",
    run: [
      [["a", "Two bolts by the door, when you've a minute."], ["b", "Odds I finish my drink first?"], ["a", "Poor."]],
      [["b", "Even money it rains this week."], ["a", "Then you'll haul my cloth under a sheet."], ["b", "I walked into that."]],
      [["a", "Sit up. You slouch like a question mark."], ["b", "It's a thinking posture."], ["a", "Think taller."]],
      [["b", "Who's the coat for?"], ["a", "Never you mind."], ["b", "Three to one, someone at the shelter."], ["a", "No bet."]],
    ],
    later: [{ who: "pablo", chapter: 4, say: [["a", "The fleet was on time."], ["b", "The fleet is always on time."], ["a", "The fleet is a handcart, Pablo."]] }],
  },
  {
    a: "pablo",
    b: "bruno",
    run: [
      [["a", "Cards later?"], ["b", "Four coins, then I walk."], ["a", "You always walk."], ["b", "That's the trick."]],
      [["b", "You ever miss the trucks?"], ["a", "The trucks, no. Knowing where everything was? Sometimes."]],
      [["a", "What are the odds you'd run a mile?"], ["b", "Kito asked. I said long."], ["a", "I'll take long."]],
      [["b", "You remembered my usual."], ["a", "I remember everybody's usual."], ["b", "I know. It's still nice."]],
    ],
    later: [{ who: "bruno", chapter: 4, say: [["a", "Heard you did Quinn's sums."], ["b", "On purpose."], ["a", "I'd have lost money on that."]] }],
  },
  {
    a: "jonah",
    b: "bruno",
    run: [
      [["a", "Caught three today!"], ["b", "Lost two?"], ["a", "How'd ya know?"], ["b", "You always lose two."]],
      [["b", "Mind if I sit?"], ["a", "River don't mind. I don't neither."]],
      [["a", "See that slick patch?"], ["b", "No."], ["a", "Fish do."], ["b", "Smart fish."]],
      [["b", "What's biting?"], ["a", "Catfish. And one boot."], ["b", "Left or right?"], ["a", "...Left."]],
    ],
    later: [{ who: "jonah", chapter: 4, say: [["b", "How are the calves?"], ["a", "One follows me round!"], ["b", "Smart calf."]] }],
  },
  {
    a: "yusuf",
    b: "pierre",
    run: [
      [["a", "You are salting that too early."], ["b", "You are standing too close."], ["a", "Both things are true."]],
      [["b", "Pepper is not a personality."], ["a", "It is in my family."], ["b", "That explains much."]],
      [["a", "Try the lemon."], ["b", "No."], ["a", "A little."], ["b", "...Hm. No. Again."]],
      [["b", "Your fish was not wrong."], ["a", "Your sauce was not wrong."], ["b", "We understand each other."]],
    ],
    later: [{ who: "pierre", chapter: 4, say: [["a", "Twelve plates, I heard."], ["b", "It was nothing."], ["a", "It was twelve somethings."]] }],
  },
  {
    a: "uma",
    b: "ray",
    run: [
      [["a", "You came in early on the second verse."], ["b", "The verse was late."]],
      [["b", "Mm."], ["a", "Was that agreement?"], ["b", "Mm."], ["a", "I shall take it as agreement."]],
      [["a", "The basses were strong today."], ["b", "There's one bass."], ["a", "As I said."]],
      [["b", "Good sermon."], ["a", "You slept through it."], ["b", "Good one to sleep through."]],
    ],
    later: [
      { who: "ray", chapter: 2, say: [["a", "How did the cows find the new hymn?"], ["b", "One left."]] },
      { who: "uma", chapter: 4, say: [["b", "Tenor was flat."], ["a", "It is in the book now. With a footnote."]] },
    ],
  },
  {
    a: "gemma",
    b: "ada",
    run: [
      [["a", "That sleeve's coming away. Give it here."], ["b", "It's fine."], ["a", "It's a sleeve on borrowed time."]],
      [["b", "Who needs blankets this week?"], ["a", "Two on the east benches."], ["b", "I'll take them. Don't tell anyone."]],
      [["a", "Stand still, I'm pinning."], ["b", "I'm not a mannequin."], ["a", "No. They complain less."]],
      [["b", "Why do you do all this?"], ["a", "Somebody did it for me once."], ["b", "...Okay."]],
    ],
    later: [{ who: "ada", chapter: 3, say: [["a", "How are the hangers?"], ["b", "They're hangers."], ["a", "I'll take that as 'lovely'."]] }],
  },
  {
    a: "dev",
    b: "elsie",
    run: [
      [["a", "You've counted the bricks again."], ["b", "There are still forty-one."], ["a", "Good. Reliable wall."]],
      [["b", "You're quiet today."], ["a", "Thinking."], ["b", "I'll be quiet too, then."]],
      [["a", "What's the cat called?"], ["b", "Biscuit."], ["a", "Good name. Says what it is."]],
      [["b", "I brought a scone."], ["a", "Is it regulation?"], ["b", "It has more butter than regulation."], ["a", "Approved."]],
    ],
    later: [{ who: "dev", chapter: 2, say: [["b", "Is it a clear day?"], ["a", "Clear enough."], ["b", "Okay. I'll stay anyway."]] }],
  },
];

const key = (a: string, b: string) => [a, b].sort().join("|");
const BY_PAIR = new Map(PAIR_STORIES.map((story) => [key(story.a, story.b), story]));

export function pairStory(a: string, b: string): PairStory | undefined {
  return BY_PAIR.get(key(a, b));
}

/**
 * What these two might say to each other on this farm day: the exchange whose turn it is, and anything a settled
 * story has added. `chapters` says how much of someone's story has settled.
 */
export function pairExchanges(story: PairStory, day: number, chapters: (name: string) => number): { who: string; text: string }[][] {
  const step = Math.floor(day / PAIR_STEP_DAYS);
  const at = ((step % story.run.length) + story.run.length) % story.run.length;
  const fitting = [story.run[at], ...(story.later ?? []).filter((later) => chapters(later.who) >= later.chapter).map((later) => later.say)];
  return fitting.map((exchange) => exchange.map(([side, text]) => ({ who: side === "a" ? story.a : story.b, text })));
}
