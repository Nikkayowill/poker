/** How many effects have started. A tap reads it to tell whether something else already answered. */
let started = 0;

export function noteSound() {
  started += 1;
}

export function soundCount() {
  return started;
}
