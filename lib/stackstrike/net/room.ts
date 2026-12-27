/** Nothing that reads as another letter: no 0/O, no 1/I. */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 5;

export function makeRoomCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) code += ALPHABET[Math.min(ALPHABET.length - 1, Math.floor(random() * ALPHABET.length))];
  return code;
}

export function parseRoomCode(text: string | null | undefined): string | null {
  if (!text) return null;
  const code = text.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const letter of code) if (!ALPHABET.includes(letter)) return null;
  return code;
}

export function inviteUrl(origin: string, code: string): string {
  return `${origin}/stackstrike?room=${code}`;
}

export function roomCodeFromSearch(search: string): string | null {
  return parseRoomCode(new URLSearchParams(search).get("room"));
}
