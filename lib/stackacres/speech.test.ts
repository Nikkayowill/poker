import { readdirSync } from "node:fs";
import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StackAcresSpeech } from "@/components/arcade/stackacres/stackacres-speech";
import { describe, expect, it } from "vitest";
import { STORE_PEOPLE, STORE_SHOPPERS } from "@/lib/stackacres-td/store-cast";
import { PEOPLE } from "./talk/people";
import { charsShown, isSpeaker, REST, speakerSheet, talkFrame, typingMs } from "./speech";

describe("LPC portraits", () => {
  it("covers every character and every dialogue ID with a ten-column, three-row sheet", async () => {
    const cast = readdirSync("public/stackacres-td/characters").filter(file => file.endsWith(".json")).map(file => file.slice(0, -5));
    const market = [...STORE_SHOPPERS, ...STORE_PEOPLE.map(person => person.name)];
    for (const id of new Set([...cast, ...market, ...Object.keys(PEOPLE)])) {
      if (!isSpeaker(id)) throw new Error(`Missing portrait for ${id}`);
      const sheet = sharp(`public${speakerSheet(id)}`);
      expect(await sheet.metadata(), id).toMatchObject({ width: 640, height: 192 });
      const face = await sheet.extract({ left: 0, top: 0, width: 64, height: 64 }).ensureAlpha().raw().toBuffer();
      expect(face.some((byte, index) => index % 4 === 3 && byte > 0), id).toBe(true);
    }
  });
});

describe("speech box timing", () => {
  it("shows nothing at the start and the whole line once typed", () => {
    const line = "Wheat is a forgiving crop.";
    expect(charsShown(line, 0)).toBe(0);
    expect(charsShown(line, typingMs(line) / 2)).toBe(Math.floor(line.length / 2));
    expect(charsShown(line, typingMs(line))).toBe(line.length);
    expect(charsShown("", 0)).toBe(0);
  });
});

describe("the text box rhythm", () => {
  it("holds after a sentence and a comma, not inside a number", () => {
    expect(typingMs("Hm. Yes") - typingMs("Hm Yesx")).toBe(240);
    expect(typingMs("Oh, you") - typingMs("Ohx you")).toBe(130);
    expect(typingMs("1,200")).toBe(typingMs("12000"));
  });
});

it("breathes calmly while talking and rests when done", () => {
  const line = "a".repeat(100);
  const cols = Array.from({ length: 40 }, (_, i) => talkFrame(line, i * 100).col);
  expect(cols.filter((col, i) => i > 0 && col !== cols[i - 1])).toHaveLength(3);
  expect(talkFrame(line, typingMs(line))).toEqual(REST);
});

describe("the speech box", () => {
  const line = "Wheat is a forgiving crop.";
  const html = (bare?: boolean) => renderToStaticMarkup(createElement(StackAcresSpeech, { who: "cora", name: "Cora", line, bare }));

  it("names the speaker and gives screen readers the whole line at once", () => {
    expect(html()).toContain('class="sa-speech-name">Cora<');
    expect(html()).toContain(`class="sr-only">${line}<`);
  });
});
