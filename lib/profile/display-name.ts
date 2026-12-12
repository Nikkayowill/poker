import { z } from "zod";

export const DISPLAY_NAME_MAX = 18;

/*
 * Characters that draw nothing or reorder what is around them: control codes,
 * zero-width and joiner characters, left-to-right and right-to-left overrides,
 * and the filler characters some alphabets keep as blanks. A name made of them
 * looks empty, and an override can make "nimdA" read as "Admin".
 * 0xFE0F stays, it is what turns a symbol into an emoji.
 */
const INVISIBLE =
  /[\u0000-\u001F\u007F-\u009F­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-︎﻿ﾠ￹-￻]/g;

/** Strips invisible and direction-changing characters, folds look-alike forms, collapses spaces. */
export function cleanDisplayName(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    // Zalgo: keep at most three stacked combining marks on one letter.
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function hasVisibleCharacter(name: string): boolean {
  return /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name);
}

/** The name as zod input: bounded, cleaned, then length-checked on what is left. */
export const displayNameSchema = z
  .string()
  .max(80)
  .transform(cleanDisplayName)
  .pipe(
    z
      .string()
      .min(1)
      .max(DISPLAY_NAME_MAX)
      .refine(hasVisibleCharacter, "Use at least one letter or number."),
  );

const LOOK_ALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "!": "i",
  "|": "i",
};

/** Lowercase letters only, with the usual number-for-letter swaps undone. */
function foldForComparison(name: string): string {
  return [...name.toLowerCase()]
    .map((char) => LOOK_ALIKES[char] ?? char)
    .join("")
    .replace(/[^a-z]/g, "");
}

/*
 * Names that would pass for the team. "admin" and "moderator" are only blocked
 * at the start or end so ordinary words that contain them ("badminton") are
 * left alone; the brand names are blocked anywhere.
 */
const RESERVED_EDGES = ["admin", "moderator"];
const RESERVED_ANYWHERE = ["stackchips", "stackacres"];

/** True when a name would pass for the team. The admin-badge holder is the one profile allowed to use these. */
export function isReservedDisplayName(name: string): boolean {
  const folded = foldForComparison(name);
  if (RESERVED_ANYWHERE.some((word) => folded.includes(word))) return true;
  return RESERVED_EDGES.some((word) => folded.startsWith(word) || folded.endsWith(word));
}
