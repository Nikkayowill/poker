import { mulberry32 } from "@/lib/seeded-random";
import { clearedSlotGuesses, placedSlotGuesses, slotFilled, slotWord } from "./word-fill-in-grid";

export const GRID_SIZE = 9;

export type WordFillInGridKind = "regular" | "large";

export type WordFillInRoundStatus = "active" | "solved" | "abandoned";

const RAW_WORDS: readonly string[] = [
  "CAT", "DOG", "SUN", "RUN", "BIG", "RED", "TOP", "BOX", "CUP", "MAP",
  "BAT", "HAT", "PEN", "KEY", "LEG", "ARM", "EAR", "EYE", "JAW", "RIB",
  "TOE", "WEB", "ZOO", "BEE", "ANT", "OWL", "FOX", "COW", "PIG", "HEN",
  "ACE", "AIR", "APE", "ASH", "AXE", "BAG", "BED", "BUS", "CAN", "CAP",
  "CAR", "DEN", "DEW", "EGG", "ELF", "ELK", "ELM", "EMU", "FAN", "FIG",
  "FIN", "FOG", "GEM", "HAM", "HUT", "ICE", "INK", "JAM", "JAR", "JET",
  "LID", "LOG", "MAT", "MUD", "MUG", "NET", "NUT", "OAK", "OAR", "PAN",
  "PEA", "PIE", "PIN", "POT", "RAT", "SEA", "SKY", "TEA", "TIN", "TOY",
  "TUB", "VAN", "WAX", "YAK", "YAM",
  "TREE", "BIRD", "FISH", "LAKE", "WIND", "RAIN", "SNOW", "STAR", "MOON", "ROCK",
  "SAND", "LEAF", "SEED", "ROOT", "VINE", "WOLF", "BEAR", "DEER", "GOAT", "LAMB",
  "MULE", "HAWK", "CROW", "DUCK", "SWAN", "FROG", "TOAD", "CRAB", "CLAM", "SHIP",
  "BOAT", "CAKE", "SOUP", "RICE", "BEEF", "MILK", "SALT", "BEAN", "CORN", "PEAR",
  "PLUM", "LIME", "MINT", "HERB", "WOOD", "IRON", "GOLD", "COAL", "FIRE",
  "BARN", "BELL", "BIKE", "BONE", "BOOK", "BOOT", "BOWL", "CAMP", "CAVE", "COAT",
  "DESK", "DISH", "DOOR", "DRUM", "FARM", "FERN", "FLAG", "FORK", "GATE", "GIFT",
  "HARP", "HILL", "HIVE", "HOOK", "HORN", "KITE", "KNOT", "LAMP", "LOAF", "LOCK",
  "MAZE", "MOSS", "NEST", "OVEN", "PALM", "PARK", "PEAK", "POND", "POOL", "ROAD",
  "ROPE", "ROSE", "SAIL", "SEAL", "SOAP", "SOCK", "TENT", "TIDE", "TOWN", "TUNA",
  "VASE", "WAVE", "WELL", "WING", "YARN",
  "APPLE", "GRAPE", "LEMON", "MANGO", "MELON", "PEACH", "OCEAN", "RIVER", "STORM", "CLOUD",
  "EARTH", "PLANT", "GRASS", "STONE", "BRICK", "GLASS", "METAL", "PAPER", "CLOTH", "CHAIR",
  "TABLE", "HOUSE", "WATER", "BREAD", "PASTA", "SUGAR", "SPICE", "TOAST", "JUICE", "CREAM",
  "STEAK", "ONION", "MOUSE", "HORSE", "TIGER", "ZEBRA", "SNAKE", "WHALE", "SHARK", "EAGLE",
  "ROBIN", "TRAIN", "PLANE", "TRUCK", "WHEEL", "ROBOT", "MUSIC", "DANCE", "PAINT", "BRUSH",
  "QUEEN", "CROWN", "SWORD", "FIELD", "BEACH", "RIDGE", "CANOE",
  "ACORN", "ALARM", "ARROW", "BACON", "BADGE", "BENCH", "BERRY", "BLOCK", "CABIN", "CAMEL",
  "CANDY", "CHALK", "CHESS", "CLOCK", "CORAL", "CRANE", "DAISY", "DRESS", "FEAST", "FENCE",
  "FERRY", "FLAME", "FLOUR", "FROST", "GHOST", "GLOVE", "HONEY", "JEWEL", "KOALA", "LLAMA",
  "MAPLE", "MARSH", "MEDAL", "OLIVE", "OTTER", "PANDA", "PIANO", "PIZZA", "PLATE", "QUILT",
  "RADIO", "SALAD", "SCARF", "SHELL", "SHIRT", "SKATE", "SLIDE", "SPOON", "STOOL", "TOWEL",
  "TOWER", "TRAIL", "WAGON", "YACHT",
  "CHERRY", "FLOWER", "GARLIC", "PENCIL", "KNIGHT", "SHIELD", "FOREST", "VALLEY", "ISLAND", "BRIDGE",
  "CASTLE", "DRAGON", "WIZARD", "GOBLIN", "ANIMAL", "INSECT", "SPIDER", "BEETLE", "RABBIT", "TURTLE",
  "LIZARD", "PYTHON", "FALCON", "PIGEON", "PARROT", "TOUCAN", "SALMON", "GINGER", "PEPPER", "BUTTER",
  "CARROT", "POTATO", "TOMATO", "ORANGE", "BANANA", "WALNUT", "PEANUT",
  "ANCHOR", "BASKET", "BOTTLE", "BUCKET", "BUTTON", "CANDLE", "CANYON", "CARPET", "CIRCUS", "COOKIE",
  "COTTON", "DONKEY", "GARDEN", "GUITAR", "HAMMER", "HELMET", "JACKET", "JUNGLE", "KETTLE", "KITTEN",
  "LADDER", "MAGNET", "MEADOW", "MIRROR", "MUFFIN", "NAPKIN", "PADDLE", "PEBBLE", "PICNIC", "PILLOW",
  "PLANET", "POCKET", "PUPPET", "ROCKET", "SADDLE", "SHOVEL", "SPONGE", "TICKET", "TUNNEL", "VIOLIN",
  "WINDOW", "WINTER", "ZIPPER",
  "DOLPHIN", "PENGUIN", "SPARROW", "REPTILE", "CRICKET", "PANTHER", "LEOPARD", "GIRAFFE", "GORILLA", "HAMSTER",
  "RACCOON", "CHICKEN", "OSTRICH", "PELICAN", "HALIBUT", "LOBSTER", "CABBAGE", "PUMPKIN", "SPINACH", "AVOCADO",
  "APRICOT", "COCONUT", "PRETZEL", "BISCUIT", "POPCORN",
  "BLANKET", "CAPTAIN", "CARAVAN", "CEILING", "CHIMNEY", "COMPASS", "CRYSTAL", "CUPCAKE", "CURTAIN", "DIAMOND",
  "FEATHER", "GLACIER", "HARVEST", "JOURNEY", "KITCHEN", "LANTERN", "LIBRARY", "MONSTER", "OCTOPUS", "ORCHARD",
  "PAINTER", "PYRAMID", "RAINBOW", "SAUSAGE", "SCOOTER", "SHELTER", "TEACHER", "THUNDER", "TRACTOR", "TRUMPET",
  "VOLCANO", "WEATHER", "WHISTLE",
  "ELEPHANT", "MACKEREL", "SANDWICH", "DINOSAUR", "ANTELOPE", "MOUNTAIN", "HOSPITAL", "AIRPLANE", "BASEBALL", "FOOTBALL",
  "CAMPFIRE", "SUNSHINE", "SNOWFALL", "DAUGHTER", "BIRTHDAY", "STAIRWAY", "DOORBELL", "KEYBOARD", "NOTEBOOK", "UMBRELLA",
  "MUSHROOM",
  "BACKPACK", "BLIZZARD", "CHAMPION", "COMPUTER", "CUCUMBER", "DOORSTEP", "FIREWORK", "HAYSTACK", "HEDGEHOG", "HOMEWORK",
  "KANGAROO", "LEMONADE", "MEATBALL", "PAINTING", "RAINCOAT", "SEASHELL", "SKELETON", "SNOWBALL", "SQUIRREL", "STARFISH",
  "TOMORROW", "TREASURE", "VACATION", "WOODLAND",
  "BUTTERFLY", "CROCODILE", "WATERFALL", "RASPBERRY", "BLUEBERRY", "PINEAPPLE", "CHOCOLATE", "VEGETABLE", "TELEPHONE",
  "ADVENTURE", "SUBMARINE", "NEWSPAPER", "DIRECTION",
  "DRAGONFLY", "JELLYFISH", "SUNFLOWER", "SNOWFLAKE", "HAMBURGER", "SCARECROW", "SPACESHIP", "BUMBLEBEE", "FIREPLACE", "GRASSLAND",
  "LANDSCAPE", "LIGHTNING", "PORCUPINE", "SNOWSTORM", "BOOKSHELF", "CORNFIELD", "HAIRBRUSH", "NIGHTFALL",
];

const WORDS_BY_LENGTH: Readonly<Record<number, readonly string[]>> = (() => {
  const seen = new Set<string>();
  const buckets: Record<number, string[]> = {};
  for (const raw of RAW_WORDS) {
    const word = raw.toUpperCase();
    if (seen.has(word)) continue;
    seen.add(word);
    (buckets[word.length] ??= []).push(word);
  }
  return buckets;
})();

interface StripDef {
  orientation: "H" | "V";
  index: number;
  start: number;
  end: number;
}

interface Template {
  readonly size: number;
  readonly strips: readonly StripDef[];
}

interface Slot {
  readonly cells: readonly number[];
  readonly length: number;
}

const REGULAR_TEMPLATES: readonly Template[] = [
  {
    size: GRID_SIZE,
    strips: [
      { orientation: "H", index: 1, start: 0, end: 3 },
      { orientation: "H", index: 1, start: 5, end: 8 },
      { orientation: "H", index: 3, start: 0, end: 2 },
      { orientation: "H", index: 3, start: 4, end: 8 },
      { orientation: "H", index: 5, start: 0, end: 4 },
      { orientation: "H", index: 5, start: 6, end: 8 },
      { orientation: "H", index: 7, start: 0, end: 3 },
      { orientation: "H", index: 7, start: 5, end: 8 },
      { orientation: "V", index: 2, start: 0, end: 8 },
      { orientation: "V", index: 6, start: 0, end: 8 },
    ],
  },
  {
    size: GRID_SIZE,
    strips: [
      { orientation: "H", index: 0, start: 0, end: 2 },
      { orientation: "H", index: 0, start: 4, end: 8 },
      { orientation: "H", index: 2, start: 0, end: 4 },
      { orientation: "H", index: 2, start: 6, end: 8 },
      { orientation: "H", index: 4, start: 0, end: 3 },
      { orientation: "H", index: 4, start: 5, end: 8 },
      { orientation: "H", index: 6, start: 0, end: 2 },
      { orientation: "H", index: 6, start: 4, end: 8 },
      { orientation: "H", index: 8, start: 0, end: 4 },
      { orientation: "H", index: 8, start: 6, end: 8 },
      { orientation: "V", index: 3, start: 0, end: 8 },
      { orientation: "V", index: 5, start: 0, end: 8 },
    ],
  },
  {
    size: GRID_SIZE,
    strips: [
      { orientation: "H", index: 1, start: 0, end: 3 },
      { orientation: "H", index: 1, start: 5, end: 8 },
      { orientation: "H", index: 4, start: 0, end: 4 },
      { orientation: "H", index: 4, start: 6, end: 8 },
      { orientation: "H", index: 7, start: 0, end: 3 },
      { orientation: "H", index: 7, start: 5, end: 8 },
      { orientation: "V", index: 2, start: 1, end: 7 },
      { orientation: "V", index: 6, start: 1, end: 7 },
    ],
  },
];

function templateFromRows(rows: readonly string[]): Template {
  const size = rows.length;
  const open = (row: number, col: number) =>
    row >= 0 && row < size && col >= 0 && col < size && rows[row][col] === ".";
  const strips: StripDef[] = [];
  const covered = new Set<number>();
  for (const orientation of ["H", "V"] as const) {
    for (let index = 0; index < size; index += 1) {
      let start = -1;
      for (let offset = 0; offset <= size; offset += 1) {
        const isOpen = orientation === "H" ? open(index, offset) : open(offset, index);
        if (isOpen && start === -1) start = offset;
        if (!isOpen && start !== -1) {
          const length = offset - start;
          if (length === 2) throw new Error(`word fill-in template: two-cell run at ${orientation}${index}:${start}`);
          if (length >= 3) {
            strips.push({ orientation, index, start, end: offset - 1 });
            for (let cell = start; cell < offset; cell += 1) {
              covered.add(orientation === "H" ? index * size + cell : cell * size + index);
            }
          }
          start = -1;
        }
      }
    }
  }
  rows.forEach((line, row) => {
    if (line.length !== size) throw new Error("word fill-in template: rows must be square");
    for (let col = 0; col < size; col += 1) {
      if (open(row, col) && !covered.has(row * size + col)) {
        throw new Error(`word fill-in template: open cell ${row},${col} is in no word`);
      }
    }
  });
  return { size, strips };
}

function rotated(rows: readonly string[]): string[] {
  const size = rows.length;
  return rows.map((_, row) =>
    Array.from({ length: size }, (_unused, col) => rows[size - 1 - col][row]).join(""),
  );
}

function mirrored(rows: readonly string[]): string[] {
  return rows.map((line) => line.split("").reverse().join(""));
}

const LARGE_SPINES: readonly string[] = [
  ".....#.....",
  "#.#######.#",
  ".......#...",
  "#.###.###.#",
  "....#......",
  "#.###.###.#",
  "...#.......",
  "#.###.#####",
  "......#....",
  "#####.###.#",
  "....#......",
];

const LARGE_OFFSET: readonly string[] = [
  "......#....",
  "###.######.",
  "....#......",
  "###.###.##.",
  "#.....#....",
  "###.###.###",
  "......#....",
  ".##.###.###",
  ".....#.....",
  ".######.###",
  "...#.......",
];

const LARGE_TEMPLATES: readonly Template[] = [
  templateFromRows(LARGE_SPINES),
  templateFromRows(LARGE_OFFSET),
  templateFromRows(rotated(rotated(rotated(LARGE_SPINES)))),
  templateFromRows(mirrored(LARGE_OFFSET)),
];

/** Rounds store an index into this list, so only ever append to it. */
const TEMPLATES: readonly Template[] = [...REGULAR_TEMPLATES, ...LARGE_TEMPLATES];

function templatePool(kind: WordFillInGridKind): { first: number; count: number } {
  return kind === "large"
    ? { first: REGULAR_TEMPLATES.length, count: LARGE_TEMPLATES.length }
    : { first: 0, count: REGULAR_TEMPLATES.length };
}

export function wordFillInTemplateSize(templateIndex: number): number {
  return TEMPLATES[templateIndex]?.size ?? GRID_SIZE;
}

function slotsForTemplate(template: Template): Slot[] {
  return template.strips.map((strip) => {
    const cells: number[] = [];
    for (let offset = strip.start; offset <= strip.end; offset += 1) {
      const row = strip.orientation === "H" ? strip.index : offset;
      const col = strip.orientation === "H" ? offset : strip.index;
      cells.push(row * template.size + col);
    }
    return { cells, length: cells.length };
  });
}

function patternStringFor(template: Template): string {
  const cells = new Array<string>(template.size * template.size).fill("#");
  for (const slot of slotsForTemplate(template)) {
    for (const cell of slot.cells) cells[cell] = ".";
  }
  return cells.join("");
}

function blankGuessesFor(pattern: string): string {
  return pattern
    .split("")
    .map((cell) => (cell === "." ? "_" : "#"))
    .join("");
}

const MAX_BACKTRACK_STEPS = 20000;

function fillTemplate(template: Template, seed: number): string | null {
  const slots = slotsForTemplate(template);
  const grid = patternStringFor(template).split("");
  const random = mulberry32(seed);
  const usedWords = new Set<string>();
  const done = slots.map(() => false);
  let steps = 0;

  function fitting(slot: Slot): string[] {
    const pool = WORDS_BY_LENGTH[slot.length] ?? [];
    return pool.filter((word) => {
      if (usedWords.has(word)) return false;
      for (let i = 0; i < slot.length; i += 1) {
        const current = grid[slot.cells[i]];
        if (current !== "." && current !== word[i]) return false;
      }
      return true;
    });
  }

  function backtrack(remaining: number): boolean {
    steps += 1;
    if (steps > MAX_BACKTRACK_STEPS) return false;
    if (remaining === 0) return true;

    let pick = -1;
    let candidates: string[] = [];
    for (let index = 0; index < slots.length; index += 1) {
      if (done[index]) continue;
      const matches = fitting(slots[index]);
      if (matches.length === 0) return false;
      if (pick === -1 || matches.length < candidates.length) {
        pick = index;
        candidates = matches;
      }
    }
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const slot = slots[pick];
    for (const word of candidates) {
      const previous = slot.cells.map((cell) => grid[cell]);
      for (let i = 0; i < slot.length; i += 1) grid[slot.cells[i]] = word[i];
      usedWords.add(word);
      done[pick] = true;

      if (backtrack(remaining - 1)) return true;

      done[pick] = false;
      usedWords.delete(word);
      for (let i = 0; i < slot.length; i += 1) grid[slot.cells[i]] = previous[i];
    }
    return false;
  }

  return backtrack(slots.length) ? grid.join("") : null;
}

function wordsUsed(solution: string, template: Template): string[] {
  return slotsForTemplate(template)
    .map((slot) => slot.cells.map((cell) => solution[cell]).join(""))
    .sort();
}

export interface WordFillInRound {
  /** Never sent to the client: it rebuilds the solution. */
  seed: number;
  templateIndex: number;
  pattern: string;
  solution: string;
  guesses: string;
  words: string[];
  status: WordFillInRoundStatus;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

export function startWordFillInRound(seed: number, kind: WordFillInGridKind = "regular"): WordFillInRound {
  const normalizedSeed = seed >>> 0;
  const pool = templatePool(kind);

  for (let offset = 0; offset < pool.count; offset += 1) {
    const templateIndex = pool.first + ((normalizedSeed + offset) % pool.count);
    const template = TEMPLATES[templateIndex];
    const fillSeed = (normalizedSeed ^ Math.imul(offset + 1, 0x9e3779b9)) >>> 0;
    const solution = fillTemplate(template, fillSeed);
    if (solution === null) continue;

    const pattern = patternStringFor(template);
    return {
      seed: normalizedSeed,
      templateIndex,
      pattern,
      solution,
      guesses: blankGuessesFor(pattern),
      words: wordsUsed(solution, template),
      status: "active",
      moves: 0,
      startedAt: null,
      endedAt: null,
    };
  }

  throw new Error("word fill-in: no template could be filled from the embedded word list");
}

export type WordFillInPlaceProblem = "finished" | "no-slot" | "not-in-list" | "wrong-length" | "no-change";

export type WordFillInClearProblem = "finished" | "no-slot" | "already-empty";

export function wordFillInSlotCells(templateIndex: number): number[][] {
  const template = TEMPLATES[templateIndex];
  if (!template) return [];
  return slotsForTemplate(template).map((slot) => [...slot.cells]);
}

function slotAt(round: WordFillInRound, slotIndex: number): number[] | null {
  if (!Number.isInteger(slotIndex)) return null;
  return wordFillInSlotCells(round.templateIndex)[slotIndex] ?? null;
}

/** Any grid that uses every listed word once wins, not only the one that was generated. */
export function isWordFillInFilledFromList(round: WordFillInRound, guesses: string): boolean {
  const slots = wordFillInSlotCells(round.templateIndex);
  if (slots.length !== round.words.length) return false;
  if (!slots.every((cells) => slotFilled(guesses, cells))) return false;
  const placed = slots.map((cells) => slotWord(guesses, cells)).sort();
  const wanted = [...round.words].sort();
  return placed.every((word, i) => word === wanted[i]);
}

function clearedGuesses(round: WordFillInRound, guesses: string, slotIndex: number): string {
  return clearedSlotGuesses(guesses, wordFillInSlotCells(round.templateIndex), slotIndex);
}

function withGuesses(round: WordFillInRound, guesses: string, now: Date): WordFillInRound {
  const solved = isWordFillInFilledFromList(round, guesses);
  return {
    ...round,
    guesses,
    moves: round.moves + 1,
    startedAt: round.startedAt ?? now.toISOString(),
    status: solved ? "solved" : "active",
    endedAt: solved ? now.toISOString() : null,
  };
}

export function wordFillInPlaceProblem(
  round: WordFillInRound,
  slotIndex: number,
  word: string,
): WordFillInPlaceProblem | null {
  if (round.status !== "active") return "finished";
  const cells = slotAt(round, slotIndex);
  if (!cells) return "no-slot";
  const upper = typeof word === "string" ? word.toUpperCase() : "";
  if (!round.words.includes(upper)) return "not-in-list";
  if (upper.length !== cells.length) return "wrong-length";
  if (slotWord(round.guesses, cells) === upper) return "no-change";
  return null;
}

export function placeWordFillInWord(
  round: WordFillInRound,
  slotIndex: number,
  word: string,
  now: Date,
): WordFillInRound {
  if (wordFillInPlaceProblem(round, slotIndex, word)) return round;
  const slots = wordFillInSlotCells(round.templateIndex);
  return withGuesses(round, placedSlotGuesses(round.guesses, slots, slotIndex, word.toUpperCase()), now);
}

export function wordFillInClearProblem(
  round: WordFillInRound,
  slotIndex: number,
): WordFillInClearProblem | null {
  if (round.status !== "active") return "finished";
  const cells = slotAt(round, slotIndex);
  if (!cells) return "no-slot";
  if (clearedGuesses(round, round.guesses, slotIndex) === round.guesses) return "already-empty";
  return null;
}

export function clearWordFillInSlot(round: WordFillInRound, slotIndex: number, now: Date): WordFillInRound {
  if (wordFillInClearProblem(round, slotIndex)) return round;
  return withGuesses(round, clearedGuesses(round, round.guesses, slotIndex), now);
}

export function resignWordFillInRound(round: WordFillInRound, now: Date): WordFillInRound {
  if (round.status !== "active") return round;
  return {
    ...round,
    status: "abandoned",
    startedAt: round.startedAt ?? now.toISOString(),
    endedAt: now.toISOString(),
  };
}

export interface WordFillInView {
  templateIndex: number;
  size: number;
  pattern: string;
  status: WordFillInRoundStatus;
  guesses: string;
  words: string[];
  slots: number[][];
  solution: string | null;
  moves: number;
  startedAt: string | null;
  endedAt: string | null;
}

export function wordFillInView(round: WordFillInRound): WordFillInView {
  const over = round.status !== "active";
  return {
    templateIndex: round.templateIndex,
    size: wordFillInTemplateSize(round.templateIndex),
    pattern: round.pattern,
    status: round.status,
    guesses: round.guesses,
    words: round.words,
    slots: wordFillInSlotCells(round.templateIndex),
    solution: over ? round.solution : null,
    moves: round.moves,
    startedAt: round.startedAt,
    endedAt: round.endedAt,
  };
}
