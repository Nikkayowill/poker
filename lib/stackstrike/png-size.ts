import { readFileSync } from "node:fs";

/** The width and height written in a PNG's header, for tests that check a picture is the size the code assumes. */
export function readPng(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
