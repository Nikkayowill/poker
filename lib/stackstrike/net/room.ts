/** Room codes and invite links. A code is five letters and digits with nothing that reads as another (no 0/O, 1/I). */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 5;

/** `random` returns a number in [0, 1), like Math.random. It is passed in so a test can fix it. */
export function makeRoomCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) code += ALPHABET[Math.min(ALPHABET.length - 1, Math.floor(random() * ALPHABET.length))];
  return code;
}

/** What a person typed, or a link carried, as a code: upper case, spaces and dashes dropped. Null when it is not one. */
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

/** The code in a page's query string (`?room=K7P2X`), if there is a good one. */
export function roomCodeFromSearch(search: string): string | null {
  return parseRoomCode(new URLSearchParams(search).get("room"));
}
