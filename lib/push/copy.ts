export const COME_BACK_PUSH_COPY: readonly string[] = [
  "Your daily Gold is sitting there. Come claim it before someone else takes your seat.",
  "Case of the Mondays? Take a break and stack some chips — tap to play.",
  "The tables are still running. Your seat's open whenever you are.",
  "Your streak's on the line — one hand keeps it alive.",
  "Miss us? StackChips doesn't miss you any less. Come play a hand.",
  "Free Gold's waiting on you today. Don't leave it on the table.",
  "Bored? There's a seat with your name on it. Tap to play now.",
  "Today's daily Gold hasn't been claimed yet — it won't wait forever.",
  "Something on your stackacres is ready to sell. Go collect it.",
];

export function pickComeBackPushCopy(seed: number): string {
  const index = Math.abs(seed) % COME_BACK_PUSH_COPY.length;
  return COME_BACK_PUSH_COPY[index];
}
