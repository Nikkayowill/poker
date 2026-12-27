/** What a character is called on screen, by their stored id. */

const RENAMED: Readonly<Record<string, string>> = {
  ivy: "Beara",
  kiko: "Kito",
  maya: "Mateo",
  uma: "Umar",
};

export function displayName(id: string): string {
  return RENAMED[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}
