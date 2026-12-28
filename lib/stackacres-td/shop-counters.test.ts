import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Prop { x: number; y: number; ax: number; w: number; h: number; tag?: string }

describe("shop counters", () => {
  it.each(["elevator", "generalstore", "postoffice", "salebarn"])("answers a tap anywhere along the %s counter", (area) => {
    const { props }: { props: Prop[] } = JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8"));
    const tag = `${area}-counter`;
    const left = (prop: Prop) => prop.x - prop.ax;
    const counter = props.filter((prop) => prop.tag === tag);
    expect(counter.length).toBeGreaterThan(1);
    const dead = props.filter((prop) =>
      prop.tag !== tag &&
      counter.some((part) => prop.y === part.y && prop.h === part.h && (left(prop) + prop.w === left(part) || left(prop) === left(part) + part.w)),
    );
    expect(dead).toEqual([]);
  });
});
