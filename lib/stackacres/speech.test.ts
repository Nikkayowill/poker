import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StackAcresSpeech } from "@/components/arcade/stackacres/stackacres-speech";
import { describe, expect, it } from "vitest";
import { CHAR_MS, MAX_TYPE_MS, REST, SPEAKERS, charsShown, gestureFrame, gestureMs, speakerSheet, talkFrame, typingMs } from "./speech";

describe("speech box timing", () => {
  it("types a short line a letter at a time and caps long ones", () => {
    expect(typingMs("Howdy")).toBe(5 * CHAR_MS);
    expect(typingMs("x".repeat(500))).toBe(MAX_TYPE_MS);
  });

  it("shows nothing at the start and the whole line once typed", () => {
    const line = "Wheat is a forgiving crop.";
    expect(charsShown(line, 0)).toBe(0);
    expect(charsShown(line, typingMs(line) / 2)).toBe(Math.floor(line.length / 2));
    expect(charsShown(line, typingMs(line))).toBe(line.length);
    expect(charsShown("", 0)).toBe(0);
  });

  it("moves the mouth while typing and rests after", () => {
    const line = "A long enough line to loop the mouth a few times over.";
    expect(talkFrame(line, 0)).toEqual({ row: 0, col: 2 });
    const cols = new Set(Array.from({ length: 12 }, (_, i) => talkFrame(line, 200 + i * 100).col));
    expect([...cols].every((c) => c >= 4 && c <= 9)).toBe(true);
    expect(talkFrame(line, typingMs(line))).toEqual(REST);
  });

  it("plays a nod or a shake once, then lets go", () => {
    expect(gestureFrame("nod", 0)).toEqual({ row: 1, col: 1 });
    expect(gestureFrame("shake", 0)).toEqual({ row: 2, col: 1 });
    expect(gestureFrame("nod", gestureMs("nod"))).toBeNull();
    expect(gestureFrame("shake", gestureMs("shake"))).toBeNull();
  });

  it("has a sheet on disk for every speaker", () => {
    for (const id of SPEAKERS) expect(existsSync(`public${speakerSheet(id)}`), id).toBe(true);
  });
});

describe("the speech box", () => {
  const line = "Wheat is a forgiving crop.";
  const html = (bare?: boolean) => renderToStaticMarkup(createElement(StackAcresSpeech, { who: "cora", name: "Cora", line, bare }));

  it("names the speaker and gives screen readers the whole line at once", () => {
    expect(html()).toContain('class="sa-speech-name">Cora<');
    expect(html()).toContain(`class="sr-only">${line}<`);
  });

  it("starts with the line unsaid, holding its space, mouth opening", () => {
    expect(html()).toContain(`class="sa-speech-unsaid">${line}<`);
    expect(html()).toContain("/stackacres-td/portraits/cora-sheet.png");
    expect(html()).toContain("background-position:calc(var(--sa-px) * -128) calc(var(--sa-px) * 0)");
  });

  it("drops its own frame inside a card that has one", () => {
    expect(html(true)).toContain('class="sa-speech is-bare"');
    expect(html()).toContain('class="sa-speech"');
  });
});
