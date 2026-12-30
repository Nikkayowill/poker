/**
 * A key going down or coming up, sent on a controller's behalf to the games that listen to the keyboard themselves:
 * Space to a fish on the line and to the kitchen, C to a hunt, Escape to whatever sheet is open. The browser does
 * not act on a key a script sends, so this can press no button by itself; only code that listens for the key hears it.
 */
export function sendKey(type: "keydown" | "keyup", key: string, code: string, target: Element = document.activeElement ?? document.body): void {
  target.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
}
