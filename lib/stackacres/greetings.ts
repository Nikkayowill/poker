/**
 * What each person on the personality board says when you stop to talk or give them something: the line at
 * the top of the gift card (components/arcade/stackacres/stackacres-friendship-dialogue.tsx). Written from
 * Kayo's persona list (~/Documents/CharacterPersonalities list, 2026-12-20). Ids are the stored ones: `ivy`
 * is Beara, `kiko` Kito, `maya` Mateo and `uma` Umar.
 */

import type { NpcId } from "./friendship";

export const GIFT_GREETINGS: Readonly<Record<NpcId, readonly string[]>> = {
  ivy: ["Hey, you! Need a hand with anything?", "I fixed the coop hinge. You're welcome!", "Got a puzzle for me? Or a biscuit?"],
  ray: ["Mm. You need something?", "Chores are done. Sit a minute.", "Good work today. I noticed."],
  pierre: ["Ah, you. Bring me something good?", "Taste first, talk later.", "My kitchen is open. Mostly."],
  ada: ["What do you want?", "If this is charity, I'm not interested.", "Oh. It's you. Hey."],
  bruno: ["Hey. Nice day for doing nothing much.", "Bakery run? I'm already going.", "Good to see you. Really."],
  dev: ["Farmer. Report.", "Soil's dry. You watering enough?", "Good day for planting. Don't waste it."],
  elsie: ["Oh. Hello.", "The bakery cat had kittens. Three.", "I made biscuits. They're a bit flat."],
  gemma: ["Let me look at you. That collar's fraying.", "Something for the shelter rack?", "Stand up straight, farmer."],
  jonah: ["Well hey there, partner!", "Fish are jumpin' today, I tell ya!", "You come by to fish or to chat?"],
  kiko: ["Good to see you, my friend.", "You're standing taller today. Good.", "Have you stretched today?"],
  rhea: ["Everything alright out here?", "Quiet day. I like those.", "Need anything, you let me know."],
  vince: ["When'd you last check your smoke alarm?", "Hey, kid. Staying safe?", "Got a minute? No? Fair enough."],
  yusuf: ["You look tired. Eaten today?", "Hello, friend. All in one piece?", "Fish is on the grill if you're hungry."],
  luis: ["Dirt on your boots. Good sign.", "Come see the tomatoes when you can.", "Got a spare minute? I've got seeds."],
  pablo: ["What's the word, farmer?", "Odds are you're here for a reason.", "Pull up a stool."],
  quinn: ["Make it quick, I've got a delivery.", "Shelves are full today. Feels good.", "You checked the Supply Board yet?"],
  maya: ["Ah! My favorite customer!", "Smell that? Fresh out of the oven.", "Four AM start. Worth it, every day."],
  uma: ["Ah, hello. Tea?", "This well is older than the bridge, you know.", "Sit a moment. The bench is warm."],
};

/** One of `npc`'s greetings, picked by `random` (0 to 1). */
export function giftGreeting(npc: NpcId, random: number): string {
  const lines = GIFT_GREETINGS[npc];
  return lines[Math.min(lines.length - 1, Math.floor(random * lines.length))];
}
