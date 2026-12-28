"use client";

import clsx from "clsx";
import type { BuildCost } from "@/lib/stackacres/build-cost";

/** What a build still needs. The Build button names the price, so there is nothing to add once it can be paid. */
export function BuildCostLines({ cost }: { cost: BuildCost }) {
  if (cost.affordable) return null;
  return (
    <p className="sa-build-cost">
      {cost.lines.map((line) => (
        <span key={line.label} className={clsx("sa-build-cost-item", { "is-short": !line.met })}>
          {line.need.toLocaleString()} {line.label}
          {!line.met && Number.isFinite(line.have) && <em> (have {line.have.toLocaleString()})</em>}
        </span>
      ))}
    </p>
  );
}
