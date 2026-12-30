import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { derbyCast, type Derby } from "./fishing-trips";
import { describe, expect, it } from "vitest";
import { FishingMissCard, StackAcresCatchCard } from "@/components/arcade/stackacres/stackacres-catch-card";
import { depthTip, escapeFeedback } from "./fishing-feedback";
import { createFishingGaugeState, gaugeAccuracy, pullNet, stepFishingGauge } from "./fishing-gauge";
import { scoreCatch, startFishingRun } from "./fishing-score";

const rng = () => 0.5;
const rod = createFishingGaugeState("perch", rng);
const net = createFishingGaugeState("perch", rng, 0, "net");
const actions = { onDone() {}, onRecast() {} };

describe("feedback for the next cast", () => {
  it.each([false, true])("teaches the direction that restores rod overlap (holding %s)", (holding) => {
    let state = rod;
    for (let i = 0; i < 600 && state.phase === "playing"; i++) {
      state = stepFishingGauge(state, 16, holding, rng);
    }
    expect(state.phase).toBe("escaped");
    const miss = escapeFeedback(state);
    expect(miss.hint).toContain(holding ? "Let go" : "Hold to lift");
    expect(miss.hint).not.toMatch(/depth|net|blue/i);
  });

  it.each([
    [119, 0.35, "short", "too quick"],
    [120, 0, "low", "too low"],
    [120, 0.66, "high", "rose past"],
  ] as const)("explains the %i ms release at %f even after the net sinks", (heldMs, barPos, why, words) => {
    let state = pullNet({ ...net, barPos, net: { ...net.net!, heldMs, remainingMs: 1500 } });
    expect(state.net).toMatchObject({ tries: 1, pulls: 0, remainingMs: 500, lastMiss: why });
    for (let i = 0; i < 50; i++) state = stepFishingGauge(state, 16, false, rng);
    expect(state.phase).toBe("escaped");
    expect(state.barPos).toBeLessThan(state.fishPos);
    const miss = escapeFeedback(state);
    expect(miss.pulls).toBe("0/2 pulls");
    expect(miss.hint).toContain(words);
  });

  it("clears a previous miss on a successful pull and reports a subsequent timeout", () => {
    const missed = pullNet(stepFishingGauge(net, 16, true, rng));
    const hit = pullNet({ ...missed, barPos: 0.35, net: { ...missed.net!, resetMs: 0, heldMs: 120, remainingMs: 80 } });
    expect(hit.net?.lastMiss).toBeNull();
    expect(gaugeAccuracy(hit)).toBe(0.5);
    const end = stepFishingGauge(hit, 80, false, rng);
    expect(end.phase).toBe("escaped");
    expect(escapeFeedback(end)).toMatchObject({ title: "Time ran out", pulls: "1/2 pulls" });
  });

  it("does not invent a missed release if the player never let go", () => {
    const end = stepFishingGauge({ ...net, net: { ...net.net!, remainingMs: 50 } }, 60, true, rng);
    expect(escapeFeedback(end).title).toBe("Time ran out");
  });

  it.each(["left", "input", "frame", "cancelled"] as const)("keeps %s separate from a skill miss", (cause) => {
    const miss = escapeFeedback(net, cause);
    expect(miss.hint ?? "").not.toMatch(/release|gold|lift|depth/i);
    expect(miss.pulls).toBeUndefined();
    if (cause === "left") expect(miss).toMatchObject({ title: "Cast ended", hint: null });
  });

  it("never reveals a species, reward or depth advice after an escape", () => {
    const end = pullNet({ ...net, net: { ...net.net!, heldMs: 50, remainingMs: 700 } });
    expect(end.phase).toBe("escaped");
    const html = renderToStaticMarkup(createElement(FishingMissCard, { ...actions, miss: escapeFeedback(end) }));
    expect(html).toContain("0/2 pulls");
    expect(html).toContain("Done");
    expect(html).toContain("Try again");
    expect(html).not.toMatch(/perch|Worth|pts|fishing kit/i);
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it("offers a single depth tip on an otherwise accurate cast and clears it on a match", () => {
    const spot = { depth: "midwater", radius: 0.095, power: 0.53 } as const;
    const tip = depthTip(spot, "bottom", spot.power + spot.radius);
    expect(tip).toContain("Diving gulls");
    expect(tip).toContain("Midwater");
    expect(depthTip(spot, "bottom", 0.99)).toBeNull();
    expect(depthTip(spot, "midwater", spot.power)).toBeNull();
    const run = scoreCatch(startFishingRun(), "perch", spot.power, 1, false);
    const html = renderToStaticMarkup(createElement(StackAcresCatchCard, {
      ...actions, fish: { species: "perch", length: 250, news: "new" }, tip, run, derby: null,
    }));
    expect(html).toContain(`+${run.gained} pts`);
    expect(html).toContain(tip!);
    expect(html).toContain("Farm menu → Items");
    expect(html).toContain("General Store");
    expect(html).toContain("left of the Grain Elevator");
    expect(html).toContain("Cast again");
  });

  it("keeps the derby score on screen when the last fish gets away", () => {
    const miss = escapeFeedback(net);
    const derby = [0, 1, 2].reduce<Derby>((trip) => derbyCast(trip, null), { day: 0, rounds: [] });
    const html = renderToStaticMarkup(createElement(FishingMissCard, { ...actions, miss, derby }));
    expect(html).toContain("0 pts · Finished");
  });

  it("shows fight accuracy on every catch, and where to sell only for a new kind", () => {
    const run = scoreCatch(startFishingRun(), "perch", 0.5, 0.842);
    const html = renderToStaticMarkup(createElement(StackAcresCatchCard, {
      ...actions, fish: { species: "perch", length: 250, news: null }, tip: null, run, derby: null,
    }));
    expect(html).toContain("On the fish 84%");
    expect(html).not.toContain("Farm menu");
  });
});
