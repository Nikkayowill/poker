import { nameOfTag } from "@/lib/stackacres-td/landmark-names";
import type { Point } from "@/lib/stackacres-td/movement";

const services: Record<string, string> = {
  "market-booth": "Booth", mall: "Shop", bakery: "Shop", chapel: "Shelter", policestation: "Safety", firestation: "Safety",
};

interface Front extends Point { tag?: string; h: number }
interface Door extends Point { to: string; w: number }

// Keep the text at phone reading size across camera zooms. Hit-test the same
// rectangle in the scene so pinch and pan still start anywhere on a sign.
export class CitySigns<T extends Front> {
  private signs: {
    front: T; tag: string; at: Point; element: HTMLDivElement; action: HTMLElement;
    door: boolean; shown: () => boolean; x: number; y: number;
  }[] = [];

  add(host: HTMLElement, front: T, exits: readonly Door[], shown: () => boolean) {
    const tag = front.tag;
    if (!tag || (front.h < 128 && tag !== "market-booth")) return;
    const door = exits.find(e => e.to === tag);
    const name = tag === "inn" ? "Lantern Lounge" : tag === "home:manager" ? "Manager’s House" : nameOfTag(tag);
    if (!name) return;
    const element = document.createElement("div");
    element.dataset.citySign = tag;
    element.className = "sa-city-sign";
    element.hidden = true;
    const action = document.createElement("strong");
    element.append(name, action);
    host.append(element);
    // The large food icons sit immediately above their awnings.
    const lift = tag === "icecream" || tag === "bakery" ? 88 : 42;
    this.signs.push({
      front, tag, element, action, shown, door: Boolean(door) || tag === "inn",
      at: { x: door ? door.x + door.w / 2 : front.x, y: front.y - lift },
      x: 0, y: 0,
    });
  }

  update(toCss: (p: Point) => Point, width: number, height: number, gym: boolean, restaurant: boolean,
    owned: ReadonlySet<string>, unlocked: boolean, boothBuilt = false) {
    for (const s of this.signs) {
      const { x, y } = toCss(s.at);
      const hide = x < -48 || x > width + 48 || y < -18 || y > height + 18 || !s.shown();
      if (hide !== s.element.hidden) s.element.hidden = hide;
      if (hide) continue;
      if (s.x !== x || s.y !== y) {
        s.x = x;
        s.y = y;
        s.element.style.transform = `translate(${Math.round(x) - 48}px,${Math.round(y) - 17}px)`;
      }
      let label = s.door ? "Enter" : services[s.tag] ?? "Closed";
      if (s.tag === "market-booth") label = boothBuilt ? "Sell" : "Build";
      if (s.tag === "gym" && !gym) label = "Repair";
      if (s.tag === "restaurant" && !restaurant) label = "For sale";
      if (s.tag.startsWith("home:")) {
        label = owned.has(s.tag.slice(5)) ? "Owned" : unlocked ? "For sale" : "Locked";
      }
      if (s.action.textContent !== label) {
        s.action.textContent = label;
        s.element.dataset.kind = label === "Enter" ? "door" : label === "Closed" ? "closed" : "service";
      }
    }
  }

  closed(tag: string) {
    return this.signs.some(s => s.tag === tag && !s.door && !services[tag] && !tag.startsWith("home:"));
  }

  hit(p: Point) {
    return this.signs.find(s => !s.element.hidden && Math.abs(p.x - s.x) <= 48 && Math.abs(p.y - s.y) <= 17);
  }

  clear() {
    for (const sign of this.signs) sign.element.remove();
    this.signs = [];
  }
}
