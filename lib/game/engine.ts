import { randomInt, randomUUID } from "crypto";
import { compareScores, describeHand, evaluateHand, evaluateHandDetailed, type HandScore } from "./evaluator";
import type {
  BotPersonality,
  Card,
  GameSnapshot,
  GameState,
  LegalActions,
  PlayerAction,
  Rank,
  Seat,
  Street,
  Winner,
} from "./types";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  botAvatarCosmetics,
  botCardBackFor,
  botChipDesignsFor,
  DEFAULT_AVATAR_COSMETIC,
  DEFAULT_CARD_BACK,
} from "@/lib/cosmetics/catalog";
import { CHEAPEST_TIER, clampBuyIn, TIER_CONFIG, type StakesTier } from "./tiers";
import { DECK_TEMPLATE, makeDeck } from "./deck";
import { isSeatRebuyEligible } from "./rebuy";
import { blindLevelForHand, forfeitTournamentSeat, headsUpBlindLevelForElapsed } from "./tournament";
import { botProfiles } from "./bot-identities";
import { hashString } from "@/lib/seeded-random";

const streetOrder: Street[] = ["preflop", "flop", "turn", "river", "showdown"];
type TurnAction = Exclude<
  PlayerAction,
  { type: "next-hand" } | { type: "leave-seat" }
>;
export const SEAT_COUNT = 6;

function botProfileFor(identity: number): (typeof botProfiles)[number] {
  const length = botProfiles.length;
  return botProfiles[((identity % length) + length) % length];
}

function pickBotPersonality(): BotPersonality {
  const roll = randomInt(100);
  if (roll < 18) return "MANIAC";
  if (roll < 38) return "ROCK";
  if (roll < 52) return "CALLING_STATION";
  if (roll < 68) return "LAG";
  if (roll < 80) return "NIT";
  return "TAG";
}

/** Unique at this table by tag, preset and seat-art face. */
function pickBotIdentity(state: GameState, position: number): number {
  const others = state.seats.filter(
    (seat) => seat.position !== position && !seat.isHuman && seat.botIdentity !== null,
  );
  const taken = new Set(others.map((seat) => seat.botIdentity));
  const takenPresets = new Set(others.map((seat) => botProfileFor(seat.botIdentity!).avatarPreset));
  const takenFaces = new Set(others.map((seat) => botAvatarFor(seat.botIdentity!)));
  const offset = hashString(`${state.id}:${state.handNumber}:${position}`);
  for (let step = 0; step < botProfiles.length; step += 1) {
    const candidate = (offset + step) % botProfiles.length;
    if (
      !taken.has(candidate)
      && !takenPresets.has(botProfiles[candidate].avatarPreset)
      && !takenFaces.has(botAvatarFor(candidate))
    ) {
      return candidate;
    }
  }
  // Every preset or face already taken (a full table with fewer distinct
  // ones than seats): fall back to tag-uniqueness only.
  for (let step = 0; step < botProfiles.length; step += 1) {
    const candidate = (offset + step) % botProfiles.length;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Bot identity pool is smaller than the table.");
}

function botAvatarFor(identity: number): string {
  if (botAvatarCosmetics.length === 0) return DEFAULT_AVATAR_COSMETIC;
  return botAvatarCosmetics[identity % botAvatarCosmetics.length].id;
}

// Deadlines are persisted so a browser timer is never trusted. The override is for tests only.
export const TURN_TIMEOUT_MS = Number(process.env.RIVER_TURN_TIMEOUT_MS) || 15_000;

/** Long enough for the longest win animation to finish. */
export const NEXT_HAND_DELAY_MS = 2_800;

/** Two missed clocks is a bad connection; three is a person who has gone. */
export const MAX_MISSED_TURNS = 3;

export const TABLE_FUNDED_FLOOR = 6;

function fundedFloor(): number {
  const override = Number(process.env.RIVER_TABLE_FUNDED_FLOOR);
  return Number.isFinite(override) && override > 0 ? override : TABLE_FUNDED_FLOOR;
}

function botVoluntaryLeaveChance(): number {
  const raw = process.env.RIVER_BOT_LEAVE_CHANCE;
  if (raw !== undefined) {
    const override = Number(raw);
    if (Number.isFinite(override)) return override;
  }
  return process.env.VITEST ? 0 : 0.05;
}

/** A bot that stood up leaves its seat empty for a while before it refills. */
function botReentryDelayMinMs(): number {
  return Number(process.env.RIVER_BOT_REENTRY_DELAY_MIN_MS) || 30_000;
}
function botReentryDelayMaxMs(): number {
  return Number(process.env.RIVER_BOT_REENTRY_DELAY_MAX_MS) || 180_000;
}

export const BOT_DECISION_MIN_MS = 600;
export const BOT_DECISION_MAX_MS = 5_000;

const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function addLog(state: GameState, text: string, kind: "deal" | "action" | "win" = "action") {
  state.log.unshift({ id: randomUUID(), text, at: new Date().toISOString(), kind });
  state.log = state.log.slice(0, 18);
}

function nextSeat(
  state: GameState,
  from: number,
  predicate: (seat: Seat) => boolean,
): number | null {
  for (let offset = 1; offset <= state.seats.length; offset += 1) {
    const index = (from + offset) % state.seats.length;
    if (predicate(state.seats[index])) return index;
  }
  return null;
}

function inHand(seat: Seat) {
  return seat.status !== "out";
}

/**
 * Stands in for "is this a hard decision". Not chooseBotAction's own pick, which is random and would draw
 * different numbers if sampled twice.
 */
function botDecisionComplexity(state: GameState, seat: Seat): number {
  const toCall = Math.max(0, state.currentBet - seat.streetBet);
  if (toCall === 0) return 0.6;
  const potPressure = Math.min(1, toCall / Math.max(1, state.pot));
  const stackPressure = Math.min(1, toCall / Math.max(1, seat.stack));
  return 0.75 + 0.55 * Math.max(potPressure, stackPressure);
}

function setCurrentPlayer(state: GameState, index: number | null, now = Date.now()) {
  state.currentPlayer = index;
  if (index === null) {
    state.turnStartedAt = null;
    state.turnDeadlineAt = null;
    return;
  }
  state.turnStartedAt = new Date(now).toISOString();
  const seat = state.seats[index];
  const botThinkRanges: Record<BotPersonality, [number, number]> = {
    MANIAC: [BOT_DECISION_MIN_MS, 2_600],
    ROCK: [1_400, BOT_DECISION_MAX_MS],
    CALLING_STATION: [1_000, 3_800],
    LAG: [1_100, 2_900],
    NIT: [1_800, 4_200],
    TAG: [1_500, 3_400],
  };
  const [minimum, maximum] = botThinkRanges[seat.personality ?? "ROCK"];
  const duration = seat.isHuman
    ? TURN_TIMEOUT_MS
    : Math.max(400, Math.round(randomInt(minimum, maximum + 1) * botDecisionComplexity(state, seat)));
  state.turnDeadlineAt = new Date(now + duration).toISOString();
}

function canAct(seat: Seat) {
  return seat.status === "active" && seat.stack > 0;
}

function restoreBotControl(seat: Seat, identity: number = seat.position) {
  const fallback = botProfileFor(identity);
  seat.isHuman = false;
  seat.ownerToken = null;
  // Clears with the token, never after it. A chair that keeps the departed
  // player's profile id is a seat the table can still address as them.
  seat.profileId = null;
  seat.botIdentity = identity;
  seat.personality = pickBotPersonality();
  seat.name = fallback.name;
  seat.initials = fallback.initials;
  seat.accent = fallback.accent;
  seat.avatarUrl = fallback.avatarUrl;
  seat.avatarPreset = fallback.avatarPreset;
  seat.avatarCosmetic = botAvatarFor(identity);
  seat.adminBadge = false;
  // The deck goes back with the seat, or a bot would keep the departed player's card back.
  seat.cardBackCosmetic = botCardBackFor(identity);
  seat.chipDesigns = botChipDesignsFor(identity);
  seat.missedTurns = 0;
  // Cleared on every reseat, or a stale timestamp would linger on a funded seat.
  seat.reseatEligibleAt = null;
}

/** Must mirror releaseBustedSeats. */
function fundedSeatsAfterRelease(state: GameState): number {
  const funded = state.seats.filter((seat) => seat.stack > 0).length;
  const bustedBots = state.seats.filter((seat) => !seat.isHuman && seat.stack <= 0).length;
  return funded + Math.min(bustedBots, Math.max(0, fundedFloor() - funded));
}

/**
 * Tournament seats never rebuy, so one funded seat has won the table. Guarded on winnerProfileId so an extra call
 * cannot decide it twice.
 */
function finalizeTournamentIfDecided(state: GameState, survivor: Seat | undefined) {
  if (!state.tournament || state.tournament.winnerProfileId) return;
  if (!survivor?.profileId) return;
  state.tournament.winnerProfileId = survivor.profileId;
  state.tournament.finishedAtHand = state.handNumber;
  state.message = state.tournament.format === "heads_up"
    ? `${survivor.name} wins the match!`
    : `${survivor.name} wins the Sit & Go!`;
}

/** Only where a hand actually played out. A table that gave up for want of funded seats must not schedule one. */
export function scheduleNextHand(state: GameState, now = Date.now()) {
  // Counts seats that will be funded when the next hand is set up, since releaseBustedSeats runs first.
  const canContinue = fundedSeatsAfterRelease(state) >= 2;
  if (!canContinue) {
    state.nextHandAt = null;
    if (state.tournament) {
      const survivor = state.seats.find((seat) => seat.stack > 0);
      finalizeTournamentIfDecided(state, survivor);
    }
    return;
  }
  state.nextHandAt = new Date(now + NEXT_HAND_DELAY_MS).toISOString();
}

function reseat(state: GameState, seat: Seat) {
  restoreBotControl(seat, pickBotIdentity(state, seat.position));
  seat.stack = TIER_CONFIG[state.tier].minBuyIn;
  seat.status = "active";
}

/** Gives busted bot seats to a fresh, funded bot. A busted human keeps the seat and sits out. */
function releaseBustedSeats(state: GameState, now: number = Date.now()) {
  state.seats.forEach((seat) => {
    if (!seat.isHuman || seat.stack > 0 || seat.status === "out") return;
    addLog(
      state,
      state.tournament
        ? `${seat.name} busts out and is eliminated`
        : `${seat.name} is out of chips and sits out until they rebuy`,
    );
  });

  // A Sit & Go never refills or rotates seats: a busted seat is eliminated.
  if (state.tournament) return;

  const leaveChance = botVoluntaryLeaveChance();
  if (leaveChance > 0) {
    for (const seat of state.seats) {
      if (seat.isHuman || seat.stack <= 0) continue;
      if (state.seats.filter((other) => other.stack > 0).length <= 2) break;
      if (secureBotRandom() >= leaveChance) continue;
      const departingName = seat.name;
      seat.status = "out";
      seat.stack = 0;
      // The one place this ever gets set. A seat that busts from losing its
      // stack (below) leaves it null and refills immediately.
      seat.reseatEligibleAt = new Date(
        now + randomInt(botReentryDelayMinMs(), botReentryDelayMaxMs() + 1),
      ).toISOString();
      addLog(state, `${departingName} cashes out and heads home`);
    }
  }

  const floor = fundedFloor();
  for (const seat of state.seats) {
    if (seat.isHuman || seat.stack > 0) continue;
    if (seat.reseatEligibleAt && Date.parse(seat.reseatEligibleAt) > now) continue;
    if (state.seats.filter((other) => other.stack > 0).length >= floor) break;
    const departingName = seat.name;
    reseat(state, seat);
    addLog(state, `${departingName} busts out — ${seat.name} takes the seat`);
  }
}

function blindPositions(state: GameState) {
  if (state.seats.filter(inHand).length === 2) {
    // Heads-up: the button posts the small blind and acts first preflop.
    const small = state.buttonPosition;
    const big = nextSeat(state, small, inHand);
    return { small, big };
  }
  const small = nextSeat(state, state.buttonPosition, inHand);
  const big = small === null ? null : nextSeat(state, small, inHand);
  return { small, big };
}

function commit(seat: Seat, amount: number) {
  const paid = Math.max(0, Math.min(amount, seat.stack));
  seat.stack -= paid;
  seat.streetBet += paid;
  seat.committed += paid;
  if (seat.stack === 0) seat.status = "all-in";
  return paid;
}

function dealToCommunity(state: GameState, count: number) {
  state.deck.pop();
  for (let index = 0; index < count; index += 1) {
    const card = state.deck.pop();
    if (!card) throw new Error("The deck ran out of cards.");
    state.community.push(card);
  }
}

export function setupHand(state: GameState, firstHand = false, now: number = Date.now()) {
  if (!firstHand) releaseBustedSeats(state, now);
  // Cleared before the funded check, so a dead table leaves it null instead of keeping the deadline that led here.
  state.nextHandAt = null;
  const funded = state.seats.filter((seat) => seat.stack > 0);
  if (funded.length < 2) {
    state.status = "complete";
    state.street = "showdown";
    setCurrentPlayer(state, null);
    state.message = "Not enough players with chips to continue.";
    finalizeTournamentIfDecided(state, funded[0]);
    return;
  }

  if (!firstHand) {
    state.buttonPosition = nextSeat(state, state.buttonPosition, (seat) => seat.stack > 0)!;
    state.handNumber += 1;
  }
  if (state.tournament?.format === "sit_and_go") {
    const level = blindLevelForHand(state.handNumber, TIER_CONFIG[state.tier]);
    state.smallBlind = level.smallBlind;
    state.bigBlind = level.bigBlind;
    state.tournament.blindLevel = level.level;
  } else if (state.tournament?.format === "heads_up") {
    const elapsedMs = now - Date.parse(state.createdAt);
    const level = headsUpBlindLevelForElapsed(elapsedMs, TIER_CONFIG[state.tier]);
    state.smallBlind = level.smallBlind;
    state.bigBlind = level.bigBlind;
    state.tournament.blindLevel = level.level;
  }
  state.deck = makeDeck(randomInt);
  state.community = [];
  state.winners = [];
  state.street = "preflop";
  state.status = "playing";
  state.currentBet = 0;
  state.minRaise = state.bigBlind;
  state.pot = 0;
  state.rake = 0;
  state.message = "Cards are in the air";

  // Reads are about someone still seated; without this the map grows forever on a long-lived cash table.
  if (state.opponentReads) {
    const seatedTokens = new Set(
      state.seats.map((seat) => seat.ownerToken).filter((token): token is string => token !== null),
    );
    for (const token of Object.keys(state.opponentReads)) {
      if (!seatedTokens.has(token)) delete state.opponentReads[token];
    }
  }

  state.seats.forEach((seat) => {
    // Read before holeCards and vpip are wiped below.
    if (!firstHand && seat.isHuman && seat.ownerToken && seat.holeCards.length > 0) {
      state.opponentReads ??= {};
      const read = (state.opponentReads[seat.ownerToken] ??= {
        hands: 0,
        vpipHands: 0,
        raisesFaced: 0,
        foldsToRaise: 0,
      });
      read.hands += 1;
      if (seat.vpip) read.vpipHands += 1;
    }
    seat.status = seat.stack > 0 ? "active" : "out";
    seat.holeCards = [];
    seat.streetBet = 0;
    seat.committed = 0;
    seat.acted = false;
    seat.actedAtBet = null;
    seat.lastAction = null;
    seat.vpip = false;
    seat.bluffStreak = 0;
  });

  for (let round = 0; round < 2; round += 1) {
    let cursor = state.buttonPosition;
    for (let dealt = 0; dealt < funded.length; dealt += 1) {
      const position = nextSeat(state, cursor, inHand);
      if (position === null) break;
      const card = state.deck.pop();
      if (!card) throw new Error("The deck ran out of cards.");
      state.seats[position].holeCards.push(card);
      cursor = position;
    }
  }

  const { small, big } = blindPositions(state);
  if (small === null || big === null) throw new Error("Not enough players for blinds.");
  const smallPaid = commit(state.seats[small], state.smallBlind);
  const bigPaid = commit(state.seats[big], state.bigBlind);
  state.seats[small].lastAction = `Small blind · ${smallPaid}`;
  state.seats[big].lastAction = `Big blind · ${bigPaid}`;
  // A short big blind posts less, but everyone else still faces the full bring-in.
  state.currentBet = state.bigBlind;
  state.pot = state.seats.reduce((sum, seat) => sum + seat.committed, 0);
  setCurrentPlayer(state, nextSeat(state, big, canAct));
  addLog(state, `Hand ${state.handNumber} dealt · blinds ${state.smallBlind}/${state.bigBlind}`, "deal");
}

const BOT_STACK_DEEP_MULTIPLE = 3;

function randomBotStack(buyIn: number, bigBlind: number): number {
  const ceiling = buyIn * BOT_STACK_DEEP_MULTIPLE;
  const raw = buyIn + randomInt(ceiling - buyIn + 1);
  return Math.round(raw / bigBlind) * bigBlind;
}

export function createGame(
  hostToken: string,
  playerName = "You",
  appearance?: Pick<
    PlayerProfile,
    "id" | "isRegistered" | "initials" | "accent" | "avatarUrl" | "avatarPreset" | "equipped"
  > & { adminBadge?: boolean },
  options?: { isPrivate?: boolean; tier?: StakesTier; buyIn?: number },
): GameState {
  const now = new Date().toISOString();
  const tier = options?.tier ?? CHEAPEST_TIER;
  const config = TIER_CONFIG[tier];
  const buyIn = options?.buyIn === undefined ? 1000 : clampBuyIn(tier, options.buyIn);
  const seats: Seat[] = [
    {
      id: randomUUID(),
      name: playerName.slice(0, 18) || "You",
      initials: appearance?.initials ?? (playerName || "You").slice(0, 2).toUpperCase(),
      accent: appearance?.accent ?? "#e7c66a",
      avatarUrl: appearance?.avatarUrl ?? null,
      avatarPreset: appearance?.avatarPreset ?? "ace",
      avatarCosmetic: appearance?.equipped?.avatar2d ?? DEFAULT_AVATAR_COSMETIC,
      cardBackCosmetic: appearance?.equipped?.cardBack ?? DEFAULT_CARD_BACK,
      chipDesigns: appearance?.equipped?.chipDesigns ?? {},
      adminBadge: appearance?.adminBadge ?? false,
      position: 0,
      isHuman: true,
      ownerToken: hostToken,
      profileId: appearance?.isRegistered ? appearance.id : null,
      botIdentity: null,
      personality: null,
      stack: buyIn,
      status: "active",
      holeCards: [],
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      lastAction: null,
      missedTurns: 0,
      vpip: false,
      reseatEligibleAt: null,
    },
    ...botProfiles.slice(1, SEAT_COUNT).map((bot, index): Seat => ({
      id: randomUUID(),
      ...bot,
      avatarCosmetic: DEFAULT_AVATAR_COSMETIC,
      cardBackCosmetic: DEFAULT_CARD_BACK,
      chipDesigns: {},
      position: index + 1,
      isHuman: false,
      ownerToken: null,
      profileId: null,
      botIdentity: null,
      personality: null,
      stack: randomBotStack(buyIn, config.bigBlind),
      status: "active",
      holeCards: [],
      streetBet: 0,
      committed: 0,
      acted: false,
      actedAtBet: null,
      lastAction: null,
      missedTurns: 0,
      vpip: false,
      reseatEligibleAt: null,
    })),
  ];

  const isPrivate = options?.isPrivate ?? false;
  const state: GameState = {
    id: randomUUID(),
    hostToken,
    isPrivate,
    roomCode: isPrivate ? generateRoomCode() : null,
    tier,
    version: 1,
    status: "playing",
    street: "preflop",
    handNumber: 1,
    buttonPosition: 0,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    currentPlayer: null,
    turnStartedAt: null,
    turnDeadlineAt: null,
    nextHandAt: null,
    currentBet: 0,
    minRaise: config.bigBlind,
    pot: 0,
    rake: 0,
    deck: [],
    community: [],
    seats,
    winners: [],
    log: [],
    message: "",
    createdAt: now,
    updatedAt: now,
    tournament: null,
  };
  for (const seat of state.seats) {
    if (!seat.isHuman) restoreBotControl(seat, pickBotIdentity(state, seat.position));
  }
  setupHand(state, true);
  return state;
}

/** A heads-up match is always exactly two human seats, never bot-fillable. */
export const HEADS_UP_SEAT_COUNT = 2;

export function createHeadsUpGame(
  entrants: Array<{
    token: string;
    profile: Pick<
      PlayerProfile,
      "id" | "isRegistered" | "displayName" | "initials" | "accent" | "avatarUrl" | "avatarPreset" | "equipped"
    > & { adminBadge?: boolean };
  }>,
  tier: StakesTier,
): GameState {
  if (entrants.length !== HEADS_UP_SEAT_COUNT) {
    throw new Error(`A heads-up match needs exactly ${HEADS_UP_SEAT_COUNT} entrants.`);
  }
  const now = new Date().toISOString();
  const config = TIER_CONFIG[tier];
  const startingStack = config.minBuyIn;

  const seats: Seat[] = entrants.map((entrant, index) => ({
    id: randomUUID(),
    name: entrant.profile.displayName.slice(0, 18) || "Player",
    initials: entrant.profile.initials,
    accent: entrant.profile.accent,
    avatarUrl: entrant.profile.avatarUrl,
    avatarPreset: entrant.profile.avatarPreset,
    avatarCosmetic: entrant.profile.equipped?.avatar2d ?? DEFAULT_AVATAR_COSMETIC,
    cardBackCosmetic: entrant.profile.equipped?.cardBack ?? DEFAULT_CARD_BACK,
    chipDesigns: entrant.profile.equipped?.chipDesigns ?? {},
    adminBadge: entrant.profile.adminBadge ?? false,
    position: index,
    isHuman: true,
    ownerToken: entrant.token,
    // Set for guests too, unlike an ordinary table: settlement needs a profile to pay.
    profileId: entrant.profile.id,
    botIdentity: null,
    personality: null,
    stack: startingStack,
    status: "active",
    holeCards: [],
    streetBet: 0,
    committed: 0,
    acted: false,
    actedAtBet: null,
    lastAction: null,
    missedTurns: 0,
    vpip: false,
    reseatEligibleAt: null,
  }));

  const state: GameState = {
    id: randomUUID(),
    hostToken: entrants[0].token,
    // Never surfaced by findOpenPublicGame's cash-table matchmaking; heads-up
    // has its own quick-play/invite matchmaking that never reads this flag.
    isPrivate: true,
    roomCode: null,
    tier,
    version: 1,
    status: "playing",
    street: "preflop",
    handNumber: 1,
    buttonPosition: 0,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    currentPlayer: null,
    turnStartedAt: null,
    turnDeadlineAt: null,
    nextHandAt: null,
    currentBet: 0,
    minRaise: config.bigBlind,
    pot: 0,
    rake: 0,
    deck: [],
    community: [],
    seats,
    winners: [],
    log: [],
    message: "",
    createdAt: now,
    updatedAt: now,
    tournament: {
      format: "heads_up",
      entryFee: startingStack,
      startingStack,
      blindLevel: 0,
      finishedAtHand: null,
      winnerProfileId: null,
    },
  };
  setupHand(state, true);
  return state;
}

export function createTournamentGame(
  entrants: Array<{
    token: string;
    profile: Pick<
      PlayerProfile,
      "id" | "isRegistered" | "displayName" | "initials" | "accent" | "avatarUrl" | "avatarPreset" | "equipped"
    > & { adminBadge?: boolean };
  }>,
  tier: StakesTier,
): GameState {
  if (entrants.length !== SEAT_COUNT) {
    throw new Error(`A Sit & Go needs exactly ${SEAT_COUNT} entrants.`);
  }
  const now = new Date().toISOString();
  const config = TIER_CONFIG[tier];
  const startingStack = config.minBuyIn;

  const seats: Seat[] = entrants.map(({ token, profile }, position) => ({
    id: randomUUID(),
    name: profile.displayName.slice(0, 18) || "Player",
    initials: profile.initials,
    accent: profile.accent,
    avatarUrl: profile.avatarUrl,
    avatarPreset: profile.avatarPreset,
    avatarCosmetic: profile.equipped.avatar2d,
    cardBackCosmetic: profile.equipped.cardBack,
    chipDesigns: profile.equipped.chipDesigns,
    adminBadge: profile.adminBadge ?? false,
    position,
    isHuman: true,
    ownerToken: token,
    profileId: profile.id,
    botIdentity: null,
    personality: null,
    stack: startingStack,
    status: "active",
    holeCards: [],
    streetBet: 0,
    committed: 0,
    acted: false,
    actedAtBet: null,
    lastAction: null,
    missedTurns: 0,
    vpip: false,
    reseatEligibleAt: null,
  }));

  const state: GameState = {
    id: randomUUID(),
    hostToken: entrants[0].token,
    // Keeps the table invisible to quick play.
    isPrivate: true,
    roomCode: null,
    tier,
    version: 1,
    status: "playing",
    street: "preflop",
    handNumber: 1,
    buttonPosition: 0,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    currentPlayer: null,
    turnStartedAt: null,
    turnDeadlineAt: null,
    nextHandAt: null,
    currentBet: 0,
    minRaise: config.bigBlind,
    pot: 0,
    rake: 0,
    deck: [],
    community: [],
    seats,
    winners: [],
    log: [],
    message: "",
    createdAt: now,
    updatedAt: now,
    tournament: {
      format: "sit_and_go",
      entryFee: startingStack,
      startingStack,
      blindLevel: 0,
      finishedAtHand: null,
      winnerProfileId: null,
    },
  };
  setupHand(state, true);
  return state;
}

export function claimSeat(
  state: GameState,
  token: string,
  profile: Pick<
    PlayerProfile,
    "id" | "isRegistered" | "displayName" | "initials" | "accent" | "avatarUrl" | "avatarPreset" | "equipped"
  > & { adminBadge?: boolean },
  buyIn?: number,
): { state: GameState; seatIndex: number } {
  if (state.status === "archived") throw new Error("This table has closed.");
  const existing = state.seats.findIndex((seat) => seat.ownerToken === token);
  if (existing !== -1) return { state, seatIndex: existing };

  const seatIndex = state.seats.findIndex((seat) => seat.ownerToken === null);
  if (seatIndex === -1) throw new Error("This table is full.");

  const seat = state.seats[seatIndex];
  const paidBuyIn = buyIn === undefined ? 1000 : clampBuyIn(state.tier, buyIn);
  // The bot here may be mid-hand. Without folding it out, the player would inherit live cards they were never
  // dealt.
  const takingOverLiveHand = state.status === "playing" && seat.status !== "out";
  const wasCurrentTurn = state.currentPlayer === seatIndex;

  seat.isHuman = true;
  seat.ownerToken = token;
  // The one place a profile id enters a seat. Guests stay null: their profile dies with the cookie.
  seat.profileId = profile.isRegistered ? profile.id : null;
  seat.botIdentity = null;
  seat.personality = null;
  seat.missedTurns = 0;
  seat.name = profile.displayName.slice(0, 18) || "Player";
  seat.initials = profile.initials;
  seat.accent = profile.accent;
  seat.avatarUrl = profile.avatarUrl;
  seat.avatarPreset = profile.avatarPreset;
  seat.avatarCosmetic = profile.equipped.avatar2d;
  seat.cardBackCosmetic = profile.equipped.cardBack;
  seat.chipDesigns = profile.equipped.chipDesigns;
  seat.adminBadge = profile.adminBadge ?? false;
  // The player gets exactly what they paid for. Chips the bot already put in stay in the pot as dead money.
  seat.stack = paidBuyIn;
  // Never inherited, live hand or not: stale hole cards left over from
  // whoever or whatever sat here before are not this occupant's to see.
  seat.holeCards = [];

  if (takingOverLiveHand) {
    seat.status = "out";
    seat.acted = false;
    seat.actedAtBet = null;
    seat.lastAction = null;
    const contenders = remaining(state);
    if (contenders.length === 1) {
      awardUncontested(state, contenders[0]);
    } else if (wasCurrentTurn) {
      if (bettingComplete(state)) {
        advanceStreet(state);
      } else {
        setCurrentPlayer(state, nextSeat(state, seatIndex, canAct));
        if (state.currentPlayer === null) advanceStreet(state);
      }
    }
  }

  state.version += 1;
  state.updatedAt = new Date().toISOString();
  return { state, seatIndex };
}

export function vacateSeat(state: GameState, token: string): { state: GameState; cashedOut: number } {
  const seatIndex = state.seats.findIndex((seat) => seat.ownerToken === token);
  if (seatIndex === -1) throw new Error("You are not seated at this table.");

  const seat = state.seats[seatIndex];
  const cashedOut = seat.stack;
  restoreBotControl(seat, pickBotIdentity(state, seat.position));
  // Those chips leave with the player; keeping them here would mint the stack a second time.
  seat.stack = TIER_CONFIG[state.tier].minBuyIn;
  if (state.currentPlayer === seatIndex) setCurrentPlayer(state, seatIndex);

  return { state, cashedOut };
}

export function getLegalActions(state: GameState, seatIndex: number): LegalActions {
  const seat = state.seats[seatIndex];
  const isTurn = state.status === "playing" && state.currentPlayer === seatIndex && canAct(seat);
  const toCall = Math.max(0, state.currentBet - seat.streetBet);
  const maxRaiseTo = seat.streetBet + seat.stack;
  const minRaiseTo = state.currentBet + state.minRaise;
  const raiseReopened = !seat.acted
    || seat.actedAtBet === null
    || state.currentBet - seat.actedAtBet >= state.minRaise;
  const canMakeAggressiveAction = raiseReopened || maxRaiseTo <= state.currentBet;
  return {
    canFold: isTurn,
    canCheck: isTurn && toCall === 0,
    canCall: isTurn && toCall > 0 && seat.stack > 0,
    canRaise: isTurn
      && raiseReopened
      && maxRaiseTo > state.currentBet
      && maxRaiseTo >= minRaiseTo,
    // An all-in button cannot bypass the reopening rule. When action has not
    // reopened, shoving is available only if it is no more than a call.
    canAllIn: isTurn && seat.stack > 0 && canMakeAggressiveAction,
    toCall,
    callAmount: Math.min(toCall, seat.stack),
    minRaiseTo: Math.min(minRaiseTo, maxRaiseTo),
    maxRaiseTo,
  };
}

function bettingComplete(state: GameState) {
  return state.seats.every(
    (seat) =>
      seat.status === "folded" ||
      seat.status === "out" ||
      seat.status === "all-in" ||
      (seat.acted && seat.streetBet === state.currentBet),
  );
}

function remaining(state: GameState) {
  return state.seats.filter((seat) => seat.status !== "folded" && seat.status !== "out");
}

/** The house's cut of each pot: bot-funded tables would otherwise create Gold without limit. */
const RAKE_RATE = 0.04;
const RAKE_CAP_BB = 3;
const RAKE_MIN_POT_BB = 10;

function rakeFor(pot: number, bigBlind: number): number {
  if (pot < bigBlind * RAKE_MIN_POT_BB) return 0;
  return Math.min(Math.floor(pot * RAKE_RATE), bigBlind * RAKE_CAP_BB);
}

/** Mutates winnings in place and returns the amount taken. */
function deductRake(state: GameState, winnings: Map<string, number>): number {
  // Tournaments are never raked: their settlement pays the whole escrow.
  if (state.tournament || state.community.length === 0) return 0;
  const total = [...winnings.values()].reduce((sum, amount) => sum + amount, 0);
  const rake = rakeFor(total, state.bigBlind);
  if (rake <= 0) return 0;

  const ordered = [...winnings.entries()].sort((a, b) => b[1] - a[1]);
  let outstanding = rake;
  ordered.forEach(([seatId, amount], index) => {
    const isLast = index === ordered.length - 1;
    const share = isLast
      ? Math.min(outstanding, amount)
      : Math.min(outstanding, Math.floor((rake * amount) / total));
    outstanding -= share;
    winnings.set(seatId, amount - share);
  });
  return rake - outstanding;
}

/** Handed back rather than won, so it must never count toward the raked pot. */
function uncalledExcess(state: GameState, seat: Seat): number {
  const bestOther = state.seats.reduce(
    (best, candidate) => (candidate.id === seat.id ? best : Math.max(best, candidate.committed)),
    0,
  );
  return Math.max(0, seat.committed - bestOther);
}

function awardUncontested(state: GameState, seat: Seat) {
  const potTotal = state.seats.reduce((sum, candidate) => sum + candidate.committed, 0);
  const returned = uncalledExcess(state, seat);
  const winnings = new Map([[seat.id, potTotal - returned]]);
  state.rake = deductRake(state, winnings);
  const amount = winnings.get(seat.id)! + returned;

  seat.stack += amount;
  state.pot = potTotal;
  state.winners = [{ seatId: seat.id, name: seat.name, amount, hand: "Uncontested", bestFive: null }];
  state.street = "showdown";
  state.status = "complete";
  // An uncontested win skips advanceStreet's reset, which would leave stale bets on the felt.
  state.seats.forEach((candidate) => {
    candidate.streetBet = 0;
    candidate.acted = false;
    candidate.actedAtBet = null;
  });
  setCurrentPlayer(state, null);
  scheduleNextHand(state);
  state.message = `${seat.name} wins ${amount}`;
  addLog(state, `${seat.name} wins ${amount} uncontested`, "win");
}

function sidePotWinners(
  eligible: Seat[],
  scores: Map<string, HandScore>,
): Seat[] {
  let best: HandScore | null = null;
  let winners: Seat[] = [];
  eligible.forEach((seat) => {
    const score = scores.get(seat.id)!;
    const comparison = best ? compareScores(score, best) : 1;
    if (comparison > 0) {
      best = score;
      winners = [seat];
    } else if (comparison === 0) winners.push(seat);
  });
  return winners;
}

function showdown(state: GameState) {
  while (state.community.length < 5) {
    dealToCommunity(state, state.community.length === 0 ? 3 : 1);
  }
  const contenders = remaining(state);
  const evaluations = new Map(
    contenders.map((seat) => [seat.id, evaluateHandDetailed([...seat.holeCards, ...state.community])]),
  );
  const scores = new Map([...evaluations].map(([seatId, evaluation]) => [seatId, evaluation.score]));
  const levels = [...new Set(state.seats.map((seat) => seat.committed).filter(Boolean))].sort((a, b) => a - b);
  let previous = 0;
  const winnings = new Map<string, number>();
  // A level only one seat reached is that seat's own uncalled bet coming
  // back, kept out of the raked winnings and added back after the rake.
  const returned = new Map<string, number>();

  levels.forEach((level) => {
    const contributors = state.seats.filter((seat) => seat.committed >= level);
    const potAmount = (level - previous) * contributors.length;
    const eligible = contributors.filter((seat) => seat.status !== "folded" && seat.status !== "out");
    if (contributors.length === 1 && eligible.length === 1) {
      const seat = eligible[0];
      returned.set(seat.id, (returned.get(seat.id) ?? 0) + potAmount);
    } else if (eligible.length > 0) {
      const winners = sidePotWinners(eligible, scores);
      const share = Math.floor(potAmount / winners.length);
      let remainder = potAmount - share * winners.length;
      const ordered = [...winners].sort(
        (a, b) =>
          ((a.position - state.buttonPosition - 1 + state.seats.length) % state.seats.length) -
          ((b.position - state.buttonPosition - 1 + state.seats.length) % state.seats.length),
      );
      ordered.forEach((winner) => {
        const extra = remainder > 0 ? 1 : 0;
        remainder -= extra;
        winnings.set(winner.id, (winnings.get(winner.id) ?? 0) + share + extra);
      });
    }
    previous = level;
  });

  state.rake = deductRake(state, winnings);
  returned.forEach((amount, seatId) => winnings.set(seatId, (winnings.get(seatId) ?? 0) + amount));

  const winners: Winner[] = [...winnings.entries()].map(([seatId, amount]) => {
    const seat = state.seats.find((candidate) => candidate.id === seatId)!;
    seat.stack += amount;
    return {
      seatId,
      name: seat.name,
      amount,
      hand: scores.get(seatId)!.name,
      // Safe only here: at showdown these cards are already public. awardUncontested leaves it null.
      bestFive: evaluations.get(seatId)!.cards,
    };
  });
  state.winners = winners.sort((a, b) => b.amount - a.amount);
  state.pot = state.seats.reduce((sum, seat) => sum + seat.committed, 0);
  state.street = "showdown";
  state.status = "complete";
  // Showdown from the river also skips advanceStreet's reset.
  state.seats.forEach((candidate) => {
    candidate.streetBet = 0;
    candidate.acted = false;
    candidate.actedAtBet = null;
  });
  setCurrentPlayer(state, null);
  scheduleNextHand(state);
  state.message = winners.map((winner) => `${winner.name} wins ${winner.amount} · ${winner.hand}`).join(" / ");
  addLog(state, state.message, "win");
}

function advanceStreet(state: GameState) {
  const next = streetOrder[streetOrder.indexOf(state.street) + 1];
  if (!next || next === "showdown") {
    showdown(state);
    return;
  }
  state.street = next;
  dealToCommunity(state, next === "flop" ? 3 : 1);
  state.currentBet = 0;
  state.minRaise = state.bigBlind;
  state.seats.forEach((seat) => {
    seat.streetBet = 0;
    seat.acted = false;
    seat.actedAtBet = null;
    seat.lastAction = null;
  });
  addLog(state, `${next[0].toUpperCase()}${next.slice(1)} dealt`, "deal");

  const first = nextSeat(state, state.buttonPosition, canAct);
  setCurrentPlayer(state, first);
  state.message = `${next[0].toUpperCase()}${next.slice(1)}`;
  if (first === null || state.seats.filter(canAct).length <= 1) {
    advanceStreet(state);
  }
}

function progressAfterAction(state: GameState, actorIndex: number) {
  state.pot = state.seats.reduce((sum, seat) => sum + seat.committed, 0);
  const contenders = remaining(state);
  if (contenders.length === 1) {
    awardUncontested(state, contenders[0]);
    return;
  }
  if (bettingComplete(state)) {
    advanceStreet(state);
    return;
  }
  setCurrentPlayer(state, nextSeat(state, actorIndex, canAct));
  if (state.currentPlayer === null) advanceStreet(state);
}

function applyTurnAction(state: GameState, action: TurnAction) {
  const actorIndex = state.currentPlayer;
  if (actorIndex === null) throw new Error("There is no active turn.");
  const seat = state.seats[actorIndex];
  const legal = getLegalActions(state, actorIndex);
  const toCall = legal.toCall;

  if (state.street === "preflop" && action.type !== "fold" && action.type !== "check") {
    seat.vpip = true;
  }

  if (seat.isHuman && seat.ownerToken && toCall > 0) {
    const facingRaise = state.street === "preflop" ? state.currentBet > state.bigBlind : true;
    if (facingRaise) {
      state.opponentReads ??= {};
      const read = (state.opponentReads[seat.ownerToken] ??= {
        hands: 0,
        vpipHands: 0,
        raisesFaced: 0,
        foldsToRaise: 0,
      });
      read.raisesFaced += 1;
      if (action.type === "fold") read.foldsToRaise += 1;
    }
  }

  if (action.type === "fold") {
    if (!legal.canFold) throw new Error("Folding is not available.");
    seat.status = "folded";
    seat.acted = true;
    seat.lastAction = "Fold";
    addLog(state, `${seat.name} folds`);
  } else if (action.type === "check") {
    if (!legal.canCheck) throw new Error(`There is ${toCall} to call.`);
    seat.acted = true;
    seat.lastAction = "Check";
    addLog(state, `${seat.name} checks`);
  } else if (action.type === "call") {
    if (!legal.canCall) throw new Error("Calling is not available.");
    const paid = commit(seat, toCall);
    seat.acted = true;
    seat.lastAction = paid < toCall ? `All-in · ${paid}` : `Call · ${paid}`;
    addLog(state, `${seat.name} ${paid < toCall ? "is all-in for" : "calls"} ${paid}`);
  } else {
    if (action.type === "raise" && !legal.canRaise) {
      throw new Error("Raising is not available.");
    }
    if (action.type === "all-in" && !legal.canAllIn) {
      throw new Error("Going all-in would be an illegal raise.");
    }
    if (action.type !== "all-in" && !Number.isFinite(action.amount)) {
      throw new Error("Raise amount must be a finite number.");
    }
    const raiseTo = action.type === "all-in" ? legal.maxRaiseTo : Math.floor(action.amount);
    if (raiseTo <= state.currentBet) {
      if (action.type === "all-in") {
        const paid = commit(seat, toCall);
        seat.acted = true;
        seat.lastAction = `All-in · ${paid}`;
        addLog(state, `${seat.name} is all-in for ${paid}`);
      } else throw new Error("Raise must exceed the current bet.");
    } else {
      if (raiseTo > legal.maxRaiseTo) throw new Error("That raise exceeds your stack.");
      const openingBet = state.currentBet === 0;
      const raiseSize = raiseTo - state.currentBet;
      const isShortAllIn = raiseTo === legal.maxRaiseTo && raiseSize < state.minRaise;
      if (raiseSize < state.minRaise && !isShortAllIn) {
        throw new Error(`Minimum raise is to ${state.currentBet + state.minRaise}.`);
      }
      commit(seat, raiseTo - seat.streetBet);
      if (!isShortAllIn) {
        state.minRaise = raiseSize;
        state.seats.forEach((candidate) => {
          if (candidate.id !== seat.id && canAct(candidate)) candidate.acted = false;
        });
      }
      state.currentBet = raiseTo;
      seat.acted = true;
      seat.lastAction = seat.status === "all-in"
        ? `All-in · ${raiseTo}`
        : openingBet ? `Bet · ${raiseTo}` : `Raise to · ${raiseTo}`;
      addLog(
        state,
        `${seat.name} ${
          seat.status === "all-in" ? "is all-in for" : openingBet ? "bets" : "raises to"
        } ${raiseTo}`,
      );
    }
  }
  seat.actedAtBet = state.currentBet;
  progressAfterAction(state, actorIndex);
}

type BotRandom = () => number;

const secureBotRandom: BotRandom = () => randomInt(1_000_000) / 1_000_000;

const personalityProfiles: Record<
  BotPersonality,
  {
    aggression: number;
    callTolerance: number;
    equityAdjustment: number;
    slowPlayFrequency: number;
    postflopBetSizes: number[];
    trashContinueChance: number;
    shoveEquityDiscount: number;
    limperPunishBonus: number;
  }
> = {
  MANIAC: {
    aggression: 0.72,
    callTolerance: 0.08,
    equityAdjustment: 0.02,
    slowPlayFrequency: 0.06,
    postflopBetSizes: [0.6, 0.75, 0.9, 1.25],
    trashContinueChance: 0.38,
    shoveEquityDiscount: 0.08,
    limperPunishBonus: 0,
  },
  ROCK: {
    aggression: 0.5,
    callTolerance: 0,
    equityAdjustment: -0.005,
    slowPlayFrequency: 0.18,
    postflopBetSizes: [0.33, 0.5, 0.66, 0.75, 1],
    trashContinueChance: 0.14,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0.18,
  },
  CALLING_STATION: {
    aggression: 0.14,
    callTolerance: 0.18,
    equityAdjustment: 0,
    slowPlayFrequency: 0.12,
    postflopBetSizes: [0.4, 0.5, 0.66],
    trashContinueChance: 0.55,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0,
  },
  LAG: {
    aggression: 0.62,
    callTolerance: 0.06,
    equityAdjustment: 0,
    slowPlayFrequency: 0.1,
    postflopBetSizes: [0.5, 0.66, 0.85, 1.1],
    trashContinueChance: 0.3,
    shoveEquityDiscount: 0.03,
    limperPunishBonus: 0.1,
  },
  NIT: {
    aggression: 0.34,
    callTolerance: -0.04,
    equityAdjustment: -0.01,
    slowPlayFrequency: 0.25,
    postflopBetSizes: [0.33, 0.5, 0.66],
    trashContinueChance: 0.03,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0.06,
  },
  TAG: {
    aggression: 0.55,
    callTolerance: 0.02,
    equityAdjustment: 0,
    slowPlayFrequency: 0.12,
    postflopBetSizes: [0.5, 0.66, 0.75, 1],
    trashContinueChance: 0.1,
    shoveEquityDiscount: 0.01,
    limperPunishBonus: 0.16,
  },
};

export type PreflopHandTier = "premium" | "strong" | "playable" | "speculative" | "trash";

const rankOrder: Record<Rank, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const premiumPreflopHands = new Set(["AA", "KK", "QQ", "JJ", "AKs", "AKo"]);
const strongPreflopHands = new Set(["TT", "99", "AQs", "AQo", "AJs", "KQs"]);
const playablePreflopHands = new Set([
  "88", "77", "66", "55", "44", "33", "22",
  "ATs", "A9s", "A8s", "A7s", "A6s", "A5s", "A4s", "A3s", "A2s",
  "KJs", "KTs", "QJs", "QTs", "JTs", "T9s", "98s", "87s", "76s",
  "AJo", "KQo",
]);
const speculativePreflopHands = new Set([
  "K9s", "Q9s", "J9s", "T8s", "97s", "86s", "75s", "65s", "54s",
  "ATo", "KJo", "QJo", "JTo",
]);

function preflopKey([first, second]: Card[]): string {
  if (!first || !second) return "";
  if (first.rank === second.rank) return `${first.rank}${second.rank}`;
  const [high, low] = rankOrder[first.rank] >= rankOrder[second.rank]
    ? [first, second]
    : [second, first];
  return `${high.rank}${low.rank}${first.suit === second.suit ? "s" : "o"}`;
}

export function preflopHandTier(holeCards: Card[]): PreflopHandTier {
  const key = preflopKey(holeCards);
  if (premiumPreflopHands.has(key)) return "premium";
  if (strongPreflopHands.has(key)) return "strong";
  if (playablePreflopHands.has(key)) return "playable";
  if (speculativePreflopHands.has(key)) return "speculative";
  return "trash";
}

const cardKey = (card: Card) => `${card.rank}:${card.suit}`;
const clampUnit = (value: number) => Math.max(0, Math.min(1, value));
const BOT_BLUFF_FREQUENCY = 0.05;

function drawUnknownCard(pool: Card[], random: BotRandom): Card {
  const roll = clampUnit(random());
  const index = Math.min(pool.length - 1, Math.floor(roll * pool.length));
  return pool.splice(index, 1)[0];
}

/** Uses only what the bot may know: its own cards, the board and the number of opponents. */
export function estimateBotEquity(
  state: GameState,
  seatIndex: number,
  simulations = 56,
  random: BotRandom = secureBotRandom,
): number {
  const seat = state.seats[seatIndex];
  if (seat.holeCards.length !== 2) return 0;

  const opponents = state.seats.filter(
    (candidate, index) =>
      index !== seatIndex
      && candidate.status !== "folded"
      && candidate.status !== "out",
  ).length;
  if (opponents === 0) return 1;

  const known = new Set([...seat.holeCards, ...state.community].map(cardKey));
  const unknown = DECK_TEMPLATE.filter((card) => !known.has(cardKey(card)));
  let equity = 0;

  for (let simulation = 0; simulation < simulations; simulation += 1) {
    const pool = [...unknown];
    const opponentHands = Array.from({ length: opponents }, () => [
      drawUnknownCard(pool, random),
      drawUnknownCard(pool, random),
    ]);
    const board = [...state.community];
    while (board.length < 5) board.push(drawUnknownCard(pool, random));

    const heroScore = evaluateHand([...seat.holeCards, ...board]);
    let tiedWinners = 1;
    let beaten = false;
    opponentHands.forEach((hand) => {
      const comparison = compareScores(evaluateHand([...hand, ...board]), heroScore);
      if (comparison > 0) beaten = true;
      else if (comparison === 0) tiedWinners += 1;
    });
    if (!beaten) equity += 1 / tiedWinners;
  }

  return equity / Math.max(1, simulations);
}

function positionAdvantage(state: GameState, seatIndex: number): number {
  const order: number[] = [];
  let cursor = state.buttonPosition;
  for (let count = 0; count < state.seats.length; count += 1) {
    const next = nextSeat(
      state,
      cursor,
      (seat) => seat.status !== "folded" && seat.status !== "out",
    );
    if (next === null || order.includes(next)) break;
    order.push(next);
    cursor = next;
  }
  const position = order.indexOf(seatIndex);
  return position < 0 || order.length < 2 ? 0.5 : position / (order.length - 1);
}

function botRaiseCaps(state: GameState, legal: LegalActions): { potSizedCap: number; nonAllInCap: number } {
  const potSizedCap = state.currentBet === 0
    ? Math.max(state.bigBlind, state.pot)
    : state.currentBet + state.pot + legal.toCall;
  const nonAllInCap = legal.maxRaiseTo - Math.min(state.bigBlind, legal.maxRaiseTo);
  return { potSizedCap, nonAllInCap };
}

function botRaiseTarget(
  state: GameState,
  legal: LegalActions,
  style: (typeof personalityProfiles)[BotPersonality],
  random: BotRandom,
): number {
  let target: number;
  if (state.street === "preflop") {
    const limpers = state.seats.filter(
      (seat) => seat.vpip && seat.streetBet === state.currentBet,
    ).length;
    target = state.currentBet <= state.bigBlind
      ? state.bigBlind * (2.25 + random() * 0.9 + limpers)
      : state.currentBet * (2.35 + random() * 0.75);
  } else {
    const sizes = style.postflopBetSizes;
    const fraction = sizes[Math.min(sizes.length - 1, Math.floor(clampUnit(random()) * sizes.length))];
    const potAfterCall = Math.max(state.bigBlind, state.pot + legal.toCall);
    target = state.currentBet === 0
      ? potAfterCall * fraction
      : state.currentBet + Math.max(state.minRaise, potAfterCall * fraction);
  }

  const rounded = Math.max(
    legal.minRaiseTo,
    Math.round(target / state.bigBlind) * state.bigBlind,
  );
  const { potSizedCap, nonAllInCap } = botRaiseCaps(state, legal);
  return Math.min(potSizedCap, nonAllInCap, rounded);
}

/** The random source is injectable so tests can exercise exact branches. */
export function chooseBotAction(
  state: GameState,
  seatIndex: number,
  random: BotRandom = secureBotRandom,
): TurnAction {
  const legal = getLegalActions(state, seatIndex);
  const seat = state.seats[seatIndex];
  const style = personalityProfiles[seat.personality ?? "ROCK"];
  const liveOpponents = state.seats.filter(
    (candidate, index) =>
      index !== seatIndex
      && candidate.status !== "folded"
      && candidate.status !== "out",
  );
  const opponents = Math.max(1, liveOpponents.length);
  const allInOpponents = liveOpponents.filter((candidate) => candidate.status === "all-in").length;
  const baselineEquity = 1 / (opponents + 1);
  const rawEquity = estimateBotEquity(state, seatIndex, 56, random);
  const position = positionAdvantage(state, seatIndex);
  const effectiveEquity = clampUnit(
    rawEquity
      + style.equityAdjustment
      + (position - 0.5) * (state.street === "preflop" ? 0.08 : 0.045),
  );
  const potOdds = legal.toCall / Math.max(1, state.pot + legal.toCall);
  const decisionRoll = random();
  const startingTier = preflopHandTier(seat.holeCards);
  const tierStrength: Record<PreflopHandTier, number> = {
    premium: 4,
    strong: 3,
    playable: 2,
    speculative: 1,
    trash: 0,
  };
  const preflopStrength = tierStrength[startingTier];
  const multiwayRiskPremium = Math.min(
    0.24,
    Math.max(0, opponents - 1) * 0.025 + allInOpponents * 0.065,
  );

  const soleHumanOpponent = liveOpponents.length === 1 && liveOpponents[0].isHuman
    ? liveOpponents[0]
    : null;
  const opponentRead = soleHumanOpponent?.ownerToken
    ? state.opponentReads?.[soleHumanOpponent.ownerToken]
    : undefined;
  const hasReliableRead = Boolean(opponentRead) && opponentRead!.raisesFaced >= 6;
  const readTilt = hasReliableRead
    ? opponentRead!.foldsToRaise / opponentRead!.raisesFaced - 0.5
    : 0;

  const valueRaiseThreshold = Math.max(
    baselineEquity + 0.12 - style.aggression * 0.035 - Math.max(0, -readTilt) * 0.05,
    potOdds + 0.12 + multiwayRiskPremium,
  );
  const hasValueRaise = effectiveEquity >= valueRaiseThreshold;

  const adaptiveBluffFrequency = clampUnit(BOT_BLUFF_FREQUENCY + Math.max(0, readTilt) * 0.3);
  const priorBluffStreak = seat.bluffStreak ?? 0;
  const isContinuingBluffLine = priorBluffStreak > 0
    && state.street !== "preflop"
    && effectiveEquity < baselineEquity + 0.1;
  const barrelFrequency = Math.max(0.08, 0.5 - priorBluffStreak * 0.18);
  const bluffWindow = isContinuingBluffLine
    ? decisionRoll < barrelFrequency
    : position >= 0.58
      && effectiveEquity < baselineEquity + 0.04
      && decisionRoll < adaptiveBluffFrequency;
  const trashContinueRoll = decisionRoll < style.trashContinueChance;
  const preflopLimpers = state.street === "preflop"
    ? state.seats.filter((candidate) => candidate.vpip && candidate.streetBet === state.currentBet).length
    : 0;
  const { potSizedCap, nonAllInCap } = botRaiseCaps(state, legal);
  const shouldRaise = legal.canRaise
    && (hasValueRaise || bluffWindow)
    && legal.minRaiseTo <= Math.min(potSizedCap, nonAllInCap)
    && decisionRoll < Math.min(
      0.96,
      style.aggression
        + Math.max(0, effectiveEquity - baselineEquity)
        + (preflopLimpers > 0 ? style.limperPunishBonus : 0),
    );

  // The single exit, so seat.bluffStreak always matches what the bot did.
  const decideAction = (): TurnAction => {
    if (legal.toCall > 0) {
      if (
        state.street === "preflop"
        && startingTier === "trash"
        && !bluffWindow
        && !trashContinueRoll
      ) {
        return { type: "fold" };
      }

      const stackInBigBlinds = seat.stack / Math.max(1, state.bigBlind);
      const criticallyShort = stackInBigBlinds < 10;
      const potIsMassive = state.pot >= seat.stack;
      const preflopShove = state.street === "preflop"
        && (
          (criticallyShort && preflopStrength >= (stackInBigBlinds < 6 ? 2 : 3))
          || (potIsMassive && startingTier === "premium")
        );
      const postflopShove = state.street !== "preflop"
        && (
          (
            criticallyShort
            && effectiveEquity >= potOdds + multiwayRiskPremium + 0.18 - style.shoveEquityDiscount
          )
          || (
            potIsMassive
            && effectiveEquity >= (opponents > 1 ? 0.9 : 0.82) - style.shoveEquityDiscount
          )
        );
      if (
        legal.canAllIn
        && (preflopShove || postflopShove)
        && decisionRoll < Math.min(0.9, style.aggression + 0.08)
      ) {
        return { type: "all-in" };
      }
      if (shouldRaise && decisionRoll >= style.slowPlayFrequency) {
        return { type: "raise", amount: botRaiseTarget(state, legal, style, random) };
      }
      if (
        effectiveEquity + style.callTolerance < potOdds + multiwayRiskPremium
        || (
          state.street === "preflop"
          && allInOpponents > 0
          && preflopStrength < (allInOpponents > 1 ? 4 : 3)
        )
      ) {
        return { type: "fold" };
      }
      return legal.canCall ? { type: "call" } : { type: "fold" };
    }

    if (
      state.street === "preflop"
      && startingTier === "trash"
      && !bluffWindow
      && !trashContinueRoll
    ) {
      return legal.canCheck ? { type: "check" } : { type: "fold" };
    }
    if (shouldRaise && decisionRoll >= style.slowPlayFrequency) {
      return { type: "raise", amount: botRaiseTarget(state, legal, style, random) };
    }
    return legal.canCheck ? { type: "check" } : { type: "fold" };
  };

  const chosen = decideAction();
  const isAggressive = chosen.type === "raise" || chosen.type === "all-in";
  seat.bluffStreak = isAggressive && !hasValueRaise ? priorBluffStreak + 1 : 0;
  return chosen;
}

export function normalizeGameState(state: GameState): GameState {
  state.seats.forEach((seat) => {
    // Humans never wear a bot identity and bots never carry a profile id, so
    // a release path that forgot to clear one can't survive a round trip.
    if (seat.isHuman) seat.botIdentity = null;
    if (!seat.isHuman || typeof seat.profileId !== "string") seat.profileId = null;
  });
  if (state.currentPlayer === null || state.status !== "playing") {
    state.turnStartedAt = null;
    state.turnDeadlineAt = null;
    return state;
  }
  const startedAt = Date.parse(state.turnStartedAt ?? "");
  if (!Number.isFinite(startedAt)) {
    setCurrentPlayer(state, state.currentPlayer);
    return state;
  }
  if (!state.turnDeadlineAt || !Number.isFinite(Date.parse(state.turnDeadlineAt))) {
    const duration = state.seats[state.currentPlayer].isHuman
      ? TURN_TIMEOUT_MS
      : BOT_DECISION_MIN_MS;
    state.turnDeadlineAt = new Date(startedAt + duration).toISOString();
  }
  return state;
}

export interface TimedTurnAdvance {
  state: GameState;
  actorSeatId: string | null;
  action: TurnAction | null;
  timedOut: boolean;
}

/** At most one due turn. Humans check when it is free and otherwise fold. */
export interface ReleasedSeat {
  ownerToken: string;
  name: string;
  /** Chips that left the table with them, to be credited as Gold. */
  cashedOut: number;
}

/** Returns what it released: the engine cannot credit Gold, so the caller settles it. */
export function releaseInactiveSeats(state: GameState): ReleasedSeat[] {
  if (state.tournament) return [];
  const released: ReleasedSeat[] = [];
  state.seats.forEach((seat) => {
    if (!seat.isHuman || !seat.ownerToken) return;
    if (seat.missedTurns < MAX_MISSED_TURNS) return;

    const record: ReleasedSeat = {
      ownerToken: seat.ownerToken,
      name: seat.name,
      cashedOut: Math.max(0, seat.stack),
    };
    addLog(state, `${seat.name} is away and gives up the seat`);
    restoreBotControl(seat, pickBotIdentity(state, seat.position));
    seat.stack = TIER_CONFIG[state.tier].minBuyIn;
    released.push(record);
  });
  return released;
}

export function dealNextHandIfDue(
  state: GameState,
  now = Date.now(),
): { state: GameState; dealt: boolean; released: ReleasedSeat[] } {
  normalizeGameState(state);
  if (state.status !== "complete") return { state, dealt: false, released: [] };
  const due = Date.parse(state.nextHandAt ?? "");
  if (!Number.isFinite(due) || now < due) return { state, dealt: false, released: [] };

  const released = releaseInactiveSeats(state);
  setupHand(state, false, now);
  state.version += 1;
  state.updatedAt = new Date(now).toISOString();
  return { state, dealt: true, released };
}

export function advanceTimedTurn(state: GameState, now = Date.now()): TimedTurnAdvance {
  normalizeGameState(state);
  if (state.status !== "playing" || state.currentPlayer === null || !state.turnDeadlineAt) {
    return { state, actorSeatId: null, action: null, timedOut: false };
  }
  if (now < Date.parse(state.turnDeadlineAt)) {
    return { state, actorSeatId: null, action: null, timedOut: false };
  }

  const seatIndex = state.currentPlayer;
  const seat = state.seats[seatIndex];
  const timedOut = seat.isHuman;
  const actorSeatId = seat.id;

  if (timedOut && state.tournament && seat.missedTurns + 1 >= MAX_MISSED_TURNS) {
    const action: TurnAction = { type: "fold" };
    seat.missedTurns += 1;
    seat.lastAction = "Timed out · Forfeited";
    forfeitTournamentSeat(state, seatIndex);
    addLog(
      state,
      state.tournament.format === "heads_up"
        ? `${seat.name} ran out of time too many times and forfeits the match`
        : `${seat.name} ran out of time too many times and forfeits their seat`,
    );
    progressAfterAction(state, seatIndex);
    state.version += 1;
    state.updatedAt = new Date(now).toISOString();
    return { state, actorSeatId, action, timedOut };
  }

  const legal = getLegalActions(state, seatIndex);
  const action: TurnAction = timedOut
    ? legal.canCheck ? { type: "check" } : { type: "fold" }
    : chooseBotAction(state, seatIndex);

  applyTurnAction(state, action);
  if (timedOut) {
    // Only a human's expired clock counts. A bot has no attention to lose,
    // and its deadline is a pacing device rather than a decision timer.
    seat.missedTurns += 1;
    seat.lastAction = action.type === "check" ? "Timed out · Check" : "Timed out · Fold";
    addLog(
      state,
      seat.missedTurns >= MAX_MISSED_TURNS
        ? `${seat.name} ran out of time and forfeits the seat`
        : `${seat.name} ran out of time (${seat.missedTurns}/${MAX_MISSED_TURNS})`,
    );
  }
  state.version += 1;
  state.updatedAt = new Date(now).toISOString();
  return { state, actorSeatId, action, timedOut };
}

/** A backstop against looping; a real hand takes a few dozen decisions. */
const ARCHIVE_HAND_STEP_LIMIT = 200;

/**
 * Everyone away times out (check if free, otherwise fold) and bots play on, so nobody is refunded for walking away
 * from a losing spot. Works on a copy, kept only if the hand finishes.
 */
function finishAbandonedHand(state: GameState): boolean {
  const trial = structuredClone(state);
  const horizon = Date.now() + 24 * 60 * 60 * 1000;
  try {
    for (let step = 0; step < ARCHIVE_HAND_STEP_LIMIT && trial.status === "playing"; step += 1) {
      if (!advanceTimedTurn(trial, horizon).action) break;
    }
  } catch {
    return false;
  }
  if (trial.status === "playing") return false;
  Object.assign(state, trial);
  return true;
}

function voidHand(state: GameState) {
  state.seats.forEach((seat) => {
    if (seat.status !== "out") seat.stack += seat.committed;
    seat.committed = 0;
    seat.streetBet = 0;
  });
  state.pot = 0;
  state.street = "showdown";
  state.winners = [];
}

/**
 * Closes a table and reports what each human is owed. Finishes a running hand first so its pot is paid, then
 * zeroes every stack so a later read can never pay the same chips again.
 */
export function archiveTable(state: GameState, now = Date.now()): ReleasedSeat[] {
  normalizeGameState(state);
  if (state.status === "archived") return [];
  const version = state.version;

  if (state.status === "playing") {
    const humanMoneyInPot = state.seats.some(
      (seat) => seat.isHuman && seat.status !== "out" && seat.committed > 0,
    );
    const finished = !state.tournament && humanMoneyInPot && finishAbandonedHand(state);
    if (!finished) voidHand(state);
  }

  const released: ReleasedSeat[] = [];
  if (!state.tournament) {
    state.seats.forEach((seat) => {
      if (!seat.isHuman || !seat.ownerToken || seat.stack <= 0) return;
      released.push({ ownerToken: seat.ownerToken, name: seat.name, cashedOut: seat.stack });
      seat.stack = 0;
    });
  }

  state.status = "archived";
  state.nextHandAt = null;
  setCurrentPlayer(state, null);
  state.message = "This table has closed.";
  addLog(state, "The table closed after everyone left");
  state.version = version + 1;
  state.updatedAt = new Date(now).toISOString();
  return released;
}

export function applyPlayerAction(state: GameState, action: PlayerAction, callerToken: string): GameState {
  normalizeGameState(state);
  if (state.status === "archived") throw new Error("This table has closed.");
  const seatIndex = state.seats.findIndex((seat) => seat.ownerToken === callerToken);
  if (seatIndex === -1) throw new Error("You are not seated at this table.");
  if (action.type === "leave-seat") {
    if (state.tournament) {
      if (state.status === "playing") {
        const leavingSeat = state.seats[seatIndex];
        if (state.currentPlayer === seatIndex) {
          forfeitTournamentSeat(state, seatIndex);
          leavingSeat.lastAction = "Forfeited";
          addLog(
            state,
            state.tournament.format === "heads_up"
              ? `${leavingSeat.name} leaves and forfeits the match`
              : `${leavingSeat.name} leaves and forfeits their seat`,
          );
          progressAfterAction(state, seatIndex);
        } else {
          leavingSeat.missedTurns = Math.max(leavingSeat.missedTurns, MAX_MISSED_TURNS - 1);
          addLog(state, `${leavingSeat.name} is leaving and will forfeit on their next turn`);
        }
      } else {
        const leavingSeat = state.seats[seatIndex];
        const otherFundedSeats = state.seats.filter(
          (candidate, index) => index !== seatIndex && candidate.stack > 0,
        );
        if (state.tournament.winnerProfileId) {
          // Already decided: a plain exit. Forfeiting here would zero the winner's stack.
          leavingSeat.status = "out";
        } else if (leavingSeat.stack > 0 && otherFundedSeats.length === 0) {
          leavingSeat.status = "out";
          finalizeTournamentIfDecided(state, leavingSeat);
        } else {
          forfeitTournamentSeat(state, seatIndex);
          // A forfeit that leaves one funded seat decides the match now: nobody may be left to trigger the
          // next-hand pass.
          if (otherFundedSeats.length <= 1) finalizeTournamentIfDecided(state, otherFundedSeats[0]);
        }
      }
    } else {
      vacateSeat(state, callerToken);
    }
  } else if (action.type === "next-hand") {
    if (state.status !== "complete") throw new Error("Finish the current hand first.");
    const due = Date.parse(state.nextHandAt ?? "");
    if (Number.isFinite(due) && Date.now() < due) {
      throw new Error("The next hand deals on its own in a moment.");
    }
    setupHand(state);
  } else if (action.type === "rebuy") {
    if (state.tournament) {
      throw new Error(
        state.tournament.format === "heads_up"
          ? "There are no rebuys in a heads-up match."
          : "This is a Sit & Go -- there's no rebuy.",
      );
    }
    const seat = state.seats[seatIndex];
    if (seat.stack > 0) throw new Error("Your seat still has chips.");
    if (!isSeatRebuyEligible(state.status, seat.status)) {
      throw new Error("Wait for this hand to finish deciding your seat.");
    }
    seat.stack = clampBuyIn(state.tier, action.amount);
    const nextDeal = Date.parse(state.nextHandAt ?? "");
    if (state.status === "complete" && Number.isFinite(nextDeal) && Date.now() < nextDeal) {
      seat.status = "out";
    } else if (state.status === "complete") {
      seat.status = "active";
      setupHand(state);
    } else {
      seat.status = "out";
    }
  } else {
    if (state.status !== "playing") throw new Error("This hand is complete.");
    if (state.currentPlayer !== seatIndex) throw new Error("Wait for your turn.");
    // Present, by definition. Reset before the action rather than after, so a
    // throw inside applyTurnAction cannot leave the count wrong either way.
    state.seats[seatIndex].missedTurns = 0;
    applyTurnAction(state, action);
  }
  state.version += 1;
  state.updatedAt = new Date().toISOString();
  return state;
}

export function handReachedShowdown(state: GameState): boolean {
  return state.street === "showdown" && remaining(state).length > 1;
}

/** The one rule for whether a seat's hole cards became public. The live snapshot and the hand archive both read it. */
export function seatCardsWereShown(state: GameState, seat: Seat): boolean {
  return handReachedShowdown(state) && seat.status !== "folded" && seat.status !== "out";
}

export function toSnapshot(state: GameState, callerToken: string): GameSnapshot {
  const mySeatIndex = state.seats.findIndex((seat) => seat.ownerToken === callerToken);
  // opponentReads is keyed by each human's session token, so it must never
  // leave the server; the bots read it there.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping the four private fields
  const { deck, hostToken, seats, opponentReads, ...publicState } = state;
  const { small, big } = blindPositions(state);
  return {
    ...publicState,
    isSeated: mySeatIndex !== -1,
    seats: state.seats.map((seat, index) => {
      const isMine = index === mySeatIndex;
      const revealed = isMine || seatCardsWereShown(state, seat);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping ownerToken, never sent to clients
      const { ownerToken, ...publicSeat } = seat;
      return {
        ...publicSeat,
        holeCards: seat.holeCards.map((card) => (revealed ? card : null)),
        /** Gated on `revealed` like the cards: a made-hand label describes exactly those cards. */
        handLabel: revealed && seat.holeCards.length > 0
          ? describeHand([...seat.holeCards, ...state.community])
          : null,
        isDealer: seat.position === state.buttonPosition,
        isCurrent: seat.position === state.currentPlayer,
        isSmallBlind: seat.position === small,
        isBigBlind: seat.position === big,
        isMine,
        isOpen: seat.ownerToken === null,
      };
    }),
    legalActions:
      mySeatIndex !== -1 && state.currentPlayer === mySeatIndex ? getLegalActions(state, mySeatIndex) : null,
  };
}
