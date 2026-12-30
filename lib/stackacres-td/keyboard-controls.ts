import type { Point } from "./movement";

export const CONTROL_LABELS = {
  up: "Move up", left: "Move left", down: "Move down", right: "Move right", use: "Use / interact",
  tool1: "Hand", tool2: "Hoe", tool3: "Watering can", tool4: "Seed pouch",
  tool5: "Fence", tool6: "Sprinkler", tool7: "Paths", tool8: "Rod", tool9: "Cast net",
  fullscreen: "Full screen",
} as const;
export type ControlAction = keyof typeof CONTROL_LABELS;
type KeyBindings = Record<ControlAction, string>;
export const DEFAULT_BINDINGS: KeyBindings = {
  up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", use: "KeyE",
  tool1: "Digit1", tool2: "Digit2", tool3: "Digit3", tool4: "Digit4",
  tool5: "Digit5", tool6: "Digit6", tool7: "Digit7", tool8: "Digit8", tool9: "Digit9",
  fullscreen: "KeyF",
};
export const BINDINGS_STORAGE_KEY = "stackacres.keyboard.v1";
export const BINDINGS_CHANGED = "stackacres-keybindings-changed";

const ACTIONS = Object.keys(DEFAULT_BINDINGS) as ControlAction[];
const CORE: readonly ControlAction[] = ["up", "left", "down", "right", "use"];
const FALLBACKS: Record<string, ControlAction> = {
  ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right", Space: "use",
  Numpad1: "tool1", Numpad2: "tool2", Numpad3: "tool3", Numpad4: "tool4",
  Numpad5: "tool5", Numpad6: "tool6", Numpad7: "tool7", Numpad8: "tool8", Numpad9: "tool9",
};

export function isBindableKey(code: string): boolean {
  return code !== "" && code !== "Unidentified" && code !== "Escape" && !/^(Meta|OS)/.test(code);
}

const KEY_NAMES: Record<string, string> = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", IntlBackslash: "\\",
  Semicolon: ";", Quote: "'", Backquote: "`", Comma: ",", Period: ".", Slash: "/",
  NumpadAdd: "Num +", NumpadSubtract: "Num -", NumpadMultiply: "Num *", NumpadDivide: "Num /",
  NumpadDecimal: "Num .", NumpadEnter: "Num Enter",
  ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ControlLeft: "Left Ctrl", ControlRight: "Right Ctrl",
  AltLeft: "Left Alt", AltRight: "Right Alt", CapsLock: "Caps Lock", PageUp: "Page Up", PageDown: "Page Down",
};
export function keyLabel(code: string): string {
  if (!code) return "Not set";
  return KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num ");
}

export function parseBindings(raw: string | null): KeyBindings {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return { ...DEFAULT_BINDINGS };
    const saved = value as Partial<Record<ControlAction, unknown>>;
    const usable = (code: unknown): code is string => typeof code === "string" && isBindableKey(code);
    if (CORE.some((action) => !usable(saved[action])) || new Set(CORE.map((action) => saved[action])).size !== CORE.length) return { ...DEFAULT_BINDINGS };
    const bindings = { ...DEFAULT_BINDINGS };
    const taken = new Set<string>();
    // Reserve every saved key before filling gaps. A later action may now own a missing tool's digit.
    for (const action of ACTIONS) {
      const code = saved[action];
      bindings[action] = usable(code) && !taken.has(code) ? code : "";
      if (bindings[action]) taken.add(bindings[action]);
    }
    for (const action of ACTIONS) {
      const fallback = DEFAULT_BINDINGS[action];
      if (!bindings[action] && !taken.has(fallback)) bindings[action] = fallback;
    }
    return bindings;
  } catch { return { ...DEFAULT_BINDINGS }; }
}
export function readBindings(): KeyBindings {
  try { return parseBindings(localStorage.getItem(BINDINGS_STORAGE_KEY)); }
  catch { return { ...DEFAULT_BINDINGS }; }
}
export function assignKey(bindings: KeyBindings, action: ControlAction, code: string): {
  bindings: KeyBindings; swapped: ControlAction | null; conflict?: ControlAction;
} {
  const swapped = ACTIONS.find((other) => other !== action && bindings[other] === code) ?? null;
  const next = { ...bindings, [action]: code };
  if (swapped) {
    let replacement = bindings[action];
    // An unbound shortcut has nothing to trade. Movement and Use must always keep a key.
    if (!replacement && CORE.includes(swapped)) {
      replacement = DEFAULT_BINDINGS[swapped];
      if (Object.values(bindings).includes(replacement)) return { bindings, swapped: null, conflict: swapped };
    }
    next[swapped] = replacement;
  }
  return { bindings: next, swapped };
}
export function actionForKey(code: string, bindings: KeyBindings): ControlAction | undefined {
  // An action with no key is saved as "", which must not match a key press that carries no code.
  if (!code) return undefined;
  return ACTIONS.find((action) => bindings[action] === code) ?? FALLBACKS[code];
}
export function toolSlotForKey(code: string, bindings: KeyBindings): number | null {
  const action = actionForKey(code, bindings);
  return action?.startsWith("tool") ? Number(action.slice(4)) : null;
}
export function isShortcut(event: { ctrlKey: boolean; altKey: boolean; metaKey: boolean }, bindings: KeyBindings): boolean {
  const bound = (prefix: string) => ACTIONS.some((action) => bindings[action].startsWith(prefix));
  return event.metaKey || (event.ctrlKey && !bound("Control")) || (event.altKey && !bound("Alt"));
}
export function movementForKeys(keys: ReadonlySet<string>, bindings: KeyBindings): Point | null {
  const actions = new Set([...keys].map((code) => actionForKey(code, bindings)));
  const x = Number(actions.has("right")) - Number(actions.has("left"));
  const y = Number(actions.has("down")) - Number(actions.has("up"));
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : null;
}
