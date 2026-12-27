import { describe, expect, it } from "vitest";
import { guardWorldTaps } from "./world-tap-guard";

/** One event as the page sees it, on the way down to `target`. Answers whether it got through. */
function page() {
  const window = new EventTarget();
  const stop = guardWorldTaps(window, { contains: (node) => (node as unknown) === "world" });
  const send = (type: string, target: "world" | "button", detail = 1) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, { target: { value: target }, detail: { value: detail } });
    window.dispatchEvent(event);
    return !event.defaultPrevented;
  };
  return { send, stop };
}

describe("a tap that starts on the world", () => {
  it("never presses what opened under it", () => {
    const { send } = page();
    send("pointerdown", "world");
    expect(send("mousedown", "button")).toBe(false);
    expect(send("click", "button")).toBe(false);
  });

  it("still clicks the world itself", () => {
    const { send } = page();
    send("pointerdown", "world");
    expect(send("click", "world")).toBe(true);
  });

  it("leaves the next tap alone", () => {
    const { send } = page();
    send("pointerdown", "world");
    send("click", "button");
    send("pointerdown", "button");
    expect(send("click", "button")).toBe(true);
  });

  it("lets a key press a focused button", () => {
    const { send } = page();
    send("pointerdown", "world");
    expect(send("click", "button", 0)).toBe(true);
  });

  it("stops when the world does", () => {
    const { send, stop } = page();
    send("pointerdown", "world");
    stop();
    expect(send("click", "button")).toBe(true);
  });
});
