import type { Point } from "./movement";

export const CONTROL_LABELS = { up: "Move up", left: "Move left", down: "Move down", right: "Move right", use: "Use / interact" } as const;
export type ControlAction = keyof typeof CONTROL_LABELS;
export type KeyBindings = Record<ControlAction, string>;
export const DEFAULT_BINDINGS: KeyBindings = { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", use: "KeyE" };
export const BINDINGS_STORAGE_KEY = "stackacres.keyboard.v1";
export const BINDINGS_CHANGED = "stackacres-keybindings-changed";
const ARROWS: Record<string, ControlAction> = { ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right" };

// Keep browser navigation, modifiers and the permanent arrow keys available.
export function isBindableKey(code: string): boolean {
  return /^(Key[A-Z]|Digit[0-9]|Space)$/.test(code);
}
export function keyLabel(code: string): string {
  return code.replace(/^Key|^Digit/, "");
}
export function parseBindings(raw: string | null): KeyBindings {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return { ...DEFAULT_BINDINGS };
    const keys = Object.keys(DEFAULT_BINDINGS) as ControlAction[];
    const candidate = value as KeyBindings;
    if (keys.some((key) => typeof candidate[key] !== "string" || !isBindableKey(candidate[key])) || new Set(keys.map((key) => candidate[key])).size !== keys.length) return { ...DEFAULT_BINDINGS };
    return Object.fromEntries(keys.map((key) => [key, candidate[key]])) as KeyBindings;
  } catch { return { ...DEFAULT_BINDINGS }; }
}
export function readBindings(): KeyBindings {
  try { return parseBindings(localStorage.getItem(BINDINGS_STORAGE_KEY)); }
  catch { return { ...DEFAULT_BINDINGS }; }
}
export function actionForKey(code: string, bindings: KeyBindings): ControlAction | undefined {
  return ARROWS[code] ?? (Object.keys(bindings) as ControlAction[]).find((action) => bindings[action] === code);
}
export function movementForKeys(keys: ReadonlySet<string>, bindings: KeyBindings): Point | null {
  const actions = new Set([...keys].map((code) => actionForKey(code, bindings)));
  const x = Number(actions.has("right")) - Number(actions.has("left"));
  const y = Number(actions.has("down")) - Number(actions.has("up"));
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : null;
}
