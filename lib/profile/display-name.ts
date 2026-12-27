import { z } from "zod";

export const DISPLAY_NAME_MAX = 18;

const INVISIBLE =
  /[\u0000-\u001F\u007F-\u009F­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-︎﻿ﾠ￹-￻]/g;

export function cleanDisplayName(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function hasVisibleCharacter(name: string): boolean {
  return /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name);
}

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

const RESERVED_EDGES = ["admin", "moderator"];
const RESERVED_ANYWHERE = ["stackchips", "stackacres"];

export function isReservedDisplayName(name: string): boolean {
  const folded = foldForComparison(name);
  if (RESERVED_ANYWHERE.some((word) => folded.includes(word))) return true;
  return RESERVED_EDGES.some((word) => folded.startsWith(word) || folded.endsWith(word));
}
