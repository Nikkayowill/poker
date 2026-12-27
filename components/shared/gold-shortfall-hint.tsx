"use client";

import Link from "next/link";
import clsx from "clsx";
import { tapSound } from "@/lib/audio/ui-sounds";

export function GoldShortfallHint({
  needed,
  compact = false,
  className,
}: {
  needed: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <p className={clsx("gold-shortfall-hint", compact && "gold-shortfall-hint-compact", className)}>
      <span>You need {needed.toLocaleString()} Gold.</span>{" "}
      <Link href="/rewards#rewards-earn" onClick={tapSound}>Learn how to earn more Gold for free</Link>
    </p>
  );
}
