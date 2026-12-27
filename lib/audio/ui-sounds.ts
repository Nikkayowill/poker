import { playSound } from "./sound-effects";

export function tapSound() {
  playSound("ui");
}

export function selectSound() {
  playSound("select");
}

export function toggleSound() {
  playSound("toggle");
}

export function gameOnSound() {
  playSound("game-on");
}

export function clearSound() {
  playSound("clear");
}

export function comboSound() {
  playSound("combo");
}
