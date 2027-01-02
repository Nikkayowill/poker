import { woodsEncounterIsCurrent, woodsQuarry, type WoodsEncounter } from "@/lib/stackacres/deep-woods";
import "server-only";

/**
 * Deep Woods hunting, tags, equipment and shot settlement.
 */

import { ensureProfile } from "../profile-store";
import { afterBuyingTag, gameWeekOf, HUNTING_TAG_PRICE, tagLimitMessage } from "@/lib/stackacres/hunting-tags";
import { readStackAcresHunt, writeStackAcresHunt } from "../stackacres-hunt-store";
import { adjustStackAcresInventory, readStackAcresInventory, settleStackAcresHuntAtOnce } from "../stackacres-store";
import {
  harvestYield,
  QUARRY_CATALOGUE,
  type HuntingWeapon,
  huntingXp,
  isBigGame,
  RIFLE_HUNTING_LEVEL,
  rifleUnlocked,
  rollTrail,
  type ShotQuality,
  WEAPON_LABELS,
  WEAPON_PRICES,
} from "@/lib/stackacres/hunting";
import { readStackAcresSkillXp } from "../stackacres-skill-store";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
import { levelForXp } from "@/lib/stackacres/skills";
import { gameHourAt } from "@/lib/stackacres/clock";
import { drainedEnergy } from "@/lib/stackacres/fitness";
import { HUNTING_STALK_ENERGY, TOO_TIRED_TO_HUNT } from "@/lib/stackacres/energy";
import { randomInt, randomUUID } from "node:crypto";
import { type Arrow, arrowsProblem, HUNT_MIN_STALK_MS, resolveArrows, type ShotParams } from "@/lib/stackacres/hunt-shot";
import { FOUL_WORDS, MISS_WORDS, PART_WORDS, woodsAreStill } from "@/lib/stackacres/hunt-words";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import {
  adoptCommittedRevision,
  farmGameDay,
  grantSkillXp,
  moveStackAcresEnergy,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  lost,
} from "./core";
import { payForChange, savedAtOnce, undoUnlessSaved } from "./payments";
import type { StackAcresActionResult } from "./runner";

/** How long the woods stay quiet after the arrows go wide. */
const HUNT_SPOOKED_QUIET_MS = 60_000;

/** After leaving, or losing them, without a shot. Shorter than a miss, so letting them be is never the worse choice. */
const HUNT_LEFT_QUIET_MS = 20_000;

/** After a young one or a wounding hit. */
const HUNT_FOUL_QUIET_MS = 5 * 60_000;

const HUNT_ATTEMPT_LIFETIME_MS = 10 * 60_000;

/** The tag goes on the shelf only after the week's count is written; if the shelf fails, Gold and count go back. */
export async function buyStackAcresHuntingTag(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { boughtTag: true }> {
  const profile = await ensureProfile(token);
  const day = await farmGameDay(profile.id, now);
  const week = gameWeekOf(day);
  const hunt = await readStackAcresHunt(profile.id);
  const nextTags = afterBuyingTag(hunt.tags, week);
  if (!nextTags) {
    throw await refusal(profile.id, now, tagLimitMessage(day));
  }
  const tagsHeld = async () => (await readStackAcresInventory(profile.id)).hunting_tag ?? 0;
  const held = await tagsHeld();
  const landed = async () => (await tagsHeld()) > held;

  await payForChange(profile.id, now, {
    gold: HUNTING_TAG_PRICE,
    reason: "stackacres_hunting_tag",
    short: `A Hunting Tag costs ${HUNTING_TAG_PRICE} Gold.`,
    change: async () => {
      if (!(await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, tags: nextTags }, now))) {
        throw new StackAcresRequestError("The store was busy. Try that again.", 409);
      }
      try {
        await adjustStackAcresInventory(profile.id, "hunting_tag", 1);
      } catch (error) {
        if (await landed().catch(() => false)) return;
        const current = await readStackAcresHunt(profile.id).catch(() => null);
        if (current) {
          await writeStackAcresHunt(profile.id, current.version, { ...current, tags: hunt.tags }, now).catch(() => false);
        }
        throw error;
      }
    },
    landed,
  });
  return { ...(await viewAfresh(token, now)), boughtTag: true };
}

/** Bought once and kept. The rifle also wants the Hunting level. */
export async function buyStackAcresHuntingWeapon(
  token: string,
  input: { weapon: HuntingWeapon },
  now = new Date(),
): Promise<StackAcresView & { boughtWeapon: HuntingWeapon }> {
  const profile = await ensureProfile(token);
  const { weapon } = input;
  const label = WEAPON_LABELS[weapon].toLowerCase();
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.owned[weapon]) throw await refusal(profile.id, now, `You already own the ${label}.`);
  if (weapon === "rifle" && !rifleUnlocked(await readStackAcresSkillXp(profile.id))) {
    throw await refusal(profile.id, now, `The rifle needs Hunting level ${RIFLE_HUNTING_LEVEL}.`);
  }

  await payForChange(profile.id, now, {
    gold: WEAPON_PRICES[weapon],
    reason: "stackacres_hunting_weapon",
    short: `The ${label} costs ${WEAPON_PRICES[weapon].toLocaleString("en-US")} Gold.`,
    change: async () => {
      const owned = { ...hunt.owned, [weapon]: true };
      if (!(await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, owned }, now))) {
        throw new StackAcresRequestError("The store was busy. Try that again.", 409);
      }
    },
    landed: async () => (await readStackAcresHunt(profile.id)).owned[weapon],
  });
  return { ...(await viewAfresh(token, now)), boughtWeapon: weapon };
}

/** The animal is rolled here. A refused sighting quiets the woods for a moment so it cannot be rerolled for free. */
export async function startStackAcresHunt(
  token: string,
  input: { assist: boolean; weapon: HuntingWeapon; encounter?: WoodsEncounter },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  const { weapon } = input;
  if (!hunt.owned[weapon]) {
    throw await refusal(profile.id, now, `You need a ${WEAPON_LABELS[weapon].toLowerCase()} for that. The General Store sells it, under Hunting.`);
  }
  if (hunt.quietUntilMs > now.getTime()) {
    throw await refusal(profile.id, now, woodsAreStill(hunt.quietUntilMs - now.getTime()));
  }
  // A trail still open was walked away from without a word: the same as leaving it, below. Without this a browser
  // could drop a bad shot unreported and start again at once.
  if (hunt.attempt && now.getTime() - hunt.attempt.startedAtMs <= HUNT_ATTEMPT_LIFETIME_MS) {
    await writeStackAcresHunt(profile.id, hunt.version, walkedAwayFrom(hunt, now), now).catch(() => false);
    throw await refusal(profile.id, now, woodsAreStill(HUNT_LEFT_QUIET_MS));
  }

  const [skills, inventory, clockOffset] = await Promise.all([
    readStackAcresSkillXp(profile.id),
    readStackAcresInventory(profile.id),
    readStackAcresClockOffset(profile.id),
  ]);
  const level = levelForXp(skills.hunting);
  const tag = (inventory.hunting_tag ?? 0) >= 1;
  const encounter = input.encounter;
  if (encounter && !woodsEncounterIsCurrent(encounter, now.getTime() + clockOffset)) {
    throw await refusal(profile.id, now, "Those tracks have gone cold.");
  }
  const quarry = encounter ? woodsQuarry(encounter) : null;
  if (quarry) {
    const { label, bigGame, heavy } = QUARRY_CATALOGUE[quarry.species];
    if (bigGame && !tag) throw await refusal(profile.id, now, `${label} needs a Hunting Tag.`);
    if (heavy && weapon !== "rifle") throw await refusal(profile.id, now, `${label} needs a rifle.`);
  }
  const species = quarry?.species ?? rollTrail({ weapon, tag, hour: gameHourAt(now.getTime(), clockOffset) });

  const stalkEnergy = drainedEnergy(HUNTING_STALK_ENERGY, levelForXp(skills.fitness));
  const spent = await moveStackAcresEnergy(profile.id, -stalkEnergy, now);
  if (!spent) {
    throw await refusal(profile.id, now, TOO_TIRED_TO_HUNT);
  }
  const attempt = {
    id: randomUUID(),
    species,
    weapon,
    seed: quarry?.seed ?? randomInt(1, 2 ** 31 - 1),
    assist: input.assist,
    startedAtMs: now.getTime(),
    stalkedOnMap: encounter !== undefined,
  };
  let landed = false;
  try {
    landed = await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt }, now);
  } finally {
    if (!landed) await moveStackAcresEnergy(profile.id, stalkEnergy, now).catch(lost("stalk energy"));
  }
  if (!landed) {
    throw await refusal(profile.id, now, "The woods were busy. Try that again.");
  }
  return {
    ...(await view(profile, now)),
    huntStarted: { attemptId: attempt.id, species, weapon, level, seed: attempt.seed, assist: attempt.assist, encounter },
  };
}

/**
 * The browser reports its timings and the shot is replayed from the attempt's own seed, so a client cannot claim a
 * clean shot it did not make. Two things are still its word: `stalk`, which sets how near and calm the animal is
 * (see lib/stackacres/hunt-band.ts for why it cannot be checked), and which of the band he raised on. And because
 * the browser must hold the seed to draw the animal, a program can work out a perfect shot. None of that pays more
 * than a perfect hunter earns: each hunt costs its energy and big game its tag.
 */
export async function takeStackAcresShot(
  token: string,
  input: { attemptId: string; stalk: number; young?: boolean; antlers?: boolean; approach?: ShotParams["approach"]; arrows: readonly Arrow[] },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  const attempt = hunt.attempt;
  if (!attempt || attempt.id !== input.attemptId) {
    throw await refusal(profile.id, now, "That hunt is over.");
  }
  const elapsed = now.getTime() - attempt.startedAtMs;
  if (elapsed > HUNT_ATTEMPT_LIFETIME_MS) {
    await writeStackAcresHunt(profile.id, hunt.version, { ...hunt, attempt: null }, now).catch(() => false);
    throw await refusal(profile.id, now, "The animal wandered off.");
  }

  const [skills, held] = await Promise.all([readStackAcresSkillXp(profile.id), readStackAcresInventory(profile.id)]);
  const params: ShotParams = {
    species: attempt.species,
    weapon: attempt.weapon,
    level: levelForXp(skills.hunting),
    assist: attempt.assist,
    seed: attempt.seed,
    stalk: input.stalk,
    approach: input.approach,
    // Only the browser knows which of the band he raised on. Claiming a grown one gains nothing a grown one would not.
    young: input.young ?? false,
    antlers: input.antlers ?? false,
  };
  const problem = arrowsProblem(params, input.arrows);
  if (problem) throw await refusal(profile.id, now, problem, 400);
  const preAimMs = attempt.stalkedOnMap ? 0 : HUNT_MIN_STALK_MS;
  if (elapsed < input.arrows[input.arrows.length - 1].releaseMs + preAimMs) {
    throw await refusal(profile.id, now, "That shot came too fast.", 400);
  }
  const landed = resolveArrows(params, input.arrows);

  const species = attempt.species;
  const settle = (quietMs: number) =>
    writeStackAcresHunt(
      profile.id,
      hunt.version,
      { ...hunt, attempt: null, quietUntilMs: quietMs > 0 ? now.getTime() + quietMs : hunt.quietUntilMs },
      now,
    );
  const lost = async () => await refusal(profile.id, now, "That shot was already settled.");
  const bigGame = isBigGame(species);
  /** The trail closing, the tag and what comes home in one save. Null when this database can't. */
  const settleAtOnce = async (quietMs: number, goods: readonly { item: MachineItemId; quantity: number }[], xp: number) => {
    const quietUntilMs = quietMs > 0 ? now.getTime() + quietMs : hunt.quietUntilMs;
    const tried = await savedAtOnce("hunt_shot", { profileId: profile.id, species }, (key) =>
      settleStackAcresHuntAtOnce(profile.id, hunt.version, quietUntilMs, { tag: bigGame, goods, xp }, key),
    );
    if (!tried) throw new StackAcresRequestError("Couldn't confirm that shot. Look in your pack before you hunt again.", 500);
    if (tried.saved === "moved") throw await lost();
    if (tried.saved) adoptCommittedRevision(tried.saved.revision);
    return tried.saved;
  };

  const scored = { zone: landed.zone, species, stalk: input.stalk, shot: landed.score };
  if (landed.zone === "miss") {
    if (!(await settle(HUNT_SPOOKED_QUIET_MS))) throw await lost();
    return {
      ...(await view(profile, now)),
      shot: { ...scored, spooked: landed.miss ? MISS_WORDS[landed.miss] : "It got away.", xp: 0 },
    };
  }

  if (landed.foul) {
    // It was taken all the same, so the tag goes with it.
    const together = await settleAtOnce(HUNT_FOUL_QUIET_MS, [], 0);
    if (!together && !(await settle(HUNT_FOUL_QUIET_MS))) throw await lost();
    const spent = together ? together.tag : bigGame && (await adjustStackAcresInventory(profile.id, "hunting_tag", -1)) !== null;
    const where = landed.foul === "wounded" && landed.part ? `${PART_WORDS[landed.part]} ` : "";
    const words = `${where}${FOUL_WORDS[landed.foul]}${spent ? " Your tag is spent." : ""}`;
    return { ...(await view(profile, now)), shot: { ...scored, foul: landed.foul, spooked: words, xp: 0 } };
  }

  // Every hit that is not a heart or lung shot was a foul, above.
  const quality = landed.zone as ShotQuality;
  let harvest = harvestYield(species, quality);
  const xp = huntingXp(species, quality);
  const noTag = async () => ({
    ...(await view(profile, now)),
    shot: { ...scored, spooked: "You had no tag left, so you let it go.", xp: 0 },
  });

  const home = [{ item: harvest.item, quantity: harvest.quantity }, { item: "pelt" as const, quantity: harvest.pelts }];
  const together = await settleAtOnce(0, home.filter(({ quantity }) => quantity > 0), xp);
  if (together) return bigGame && !together.tag ? noTag() : { ...(await view(profile, now)), shot: { ...scored, harvest, xp } };

  if (!(await settle(0))) throw await lost();
  if (bigGame && (await adjustStackAcresInventory(profile.id, "hunting_tag", -1)) === null) return noTag();

  const bagged = async (item: MachineItemId) => ((await readStackAcresInventory(profile.id))[item] ?? 0) > (held[item] ?? 0);
  // A fox or a coyote is taken for its pelt alone, so there the pelt is the write that has to land.
  const [first, count] = harvest.quantity > 0 ? [harvest.item, harvest.quantity] : (["pelt", harvest.pelts] as const);
  try {
    await adjustStackAcresInventory(profile.id, first, count);
  } catch (error) {
    await undoUnlessSaved(error, () => bagged(first), async () => {
      if (bigGame) await adjustStackAcresInventory(profile.id, "hunting_tag", 1);
    });
  }
  if (harvest.quantity > 0 && harvest.pelts > 0) {
    try {
      await adjustStackAcresInventory(profile.id, "pelt", harvest.pelts);
    } catch (error) {
      // The meat is in the bag, so the kill stands and its tag stays spent.
      console.error("stackacres.pelts_failed", { profileId: profile.id, species, error });
      if (!(await bagged("pelt").catch(() => false))) harvest = { ...harvest, pelts: 0 };
    }
  }
  await grantSkillXp(profile.id, "hunting", xp);
  return { ...(await view(profile, now)), shot: { ...scored, harvest, xp } };
}

/** The hunt with its open trail closed and the woods quiet for as long as a miss leaves them. */
function walkedAwayFrom<T extends { attempt: unknown; quietUntilMs: number }>(hunt: T, now: Date): T {
  return { ...hunt, attempt: null, quietUntilMs: Math.max(hunt.quietUntilMs, now.getTime() + HUNT_LEFT_QUIET_MS) };
}

/**
 * Leaving a trail, or losing the animals. It costs the stalk's energy, already spent, and a short wait. The server
 * cannot tell a hunter who let them be from a browser that hid a bad shot, but the energy is the real price either way.
 */
export async function abandonStackAcresHunt(token: string, attemptId: string | undefined, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const hunt = await readStackAcresHunt(profile.id);
  if (hunt.attempt && hunt.attempt.id === attemptId) {
    await writeStackAcresHunt(profile.id, hunt.version, walkedAwayFrom(hunt, now), now).catch(() => false);
  }
  return view(profile, now);
}
