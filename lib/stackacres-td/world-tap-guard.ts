/**
 * A tap on the world can open a panel before the browser has finished with that tap. The mouse events it sends next
 * then land on whatever the panel put under the finger, which could be a Buy button. This drops them.
 *
 * Returns the call that stops it.
 */
export function guardWorldTaps(page: EventTarget, host: { contains(node: Node | null): boolean }): () => void {
  let fromWorld = false;
  const inWorld = (event: Event) => host.contains(event.target as Node | null);
  const onDown = (event: Event) => {
    fromWorld = inWorld(event);
  };
  const onMouse = (event: Event) => {
    // A key press or a script also makes a click, with no press count. Those are never part of a tap.
    if (!fromWorld || (event as MouseEvent).detail === 0 || inWorld(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const mouse = ["mousedown", "mouseup", "click"];
  page.addEventListener("pointerdown", onDown, { capture: true });
  for (const type of mouse) page.addEventListener(type, onMouse, { capture: true });
  return () => {
    page.removeEventListener("pointerdown", onDown, { capture: true });
    for (const type of mouse) page.removeEventListener(type, onMouse, { capture: true });
  };
}
