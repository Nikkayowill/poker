import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StackAcresSpeech } from "@/components/arcade/stackacres/stackacres-speech";
import { describe, expect, it } from "vitest";
import { charsShown, typingMs } from "./speech";

describe("speech box timing", () => {
  it("shows nothing at the start and the whole line once typed", () => {
    const line = "Wheat is a forgiving crop.";
    expect(charsShown(line, 0)).toBe(0);
    expect(charsShown(line, typingMs(line) / 2)).toBe(Math.floor(line.length / 2));
    expect(charsShown(line, typingMs(line))).toBe(line.length);
    expect(charsShown("", 0)).toBe(0);
  });
});

describe("the speech box", () => {
  const line = "Wheat is a forgiving crop.";
  const html = (bare?: boolean) => renderToStaticMarkup(createElement(StackAcresSpeech, { who: "cora", name: "Cora", line, bare }));

  it("names the speaker and gives screen readers the whole line at once", () => {
    expect(html()).toContain('class="sa-speech-name">Cora<');
    expect(html()).toContain(`class="sr-only">${line}<`);
  });
});
