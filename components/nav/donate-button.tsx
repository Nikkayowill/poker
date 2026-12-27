"use client";

import { BrowserOnly } from "@/components/shell/browser-only";

import Link from "next/link";
import { Heart } from "lucide-react";
import { tapSound } from "@/lib/audio/ui-sounds";

export function DonateButton({ gameId }: { gameId?: string }) {
  const href = gameId ? `/store?table=${gameId}` : "/store";
  return (
    <BrowserOnly>
      <Link className="donate-button" href={href} aria-label="Support StackChips" onClick={tapSound}>
        <Heart size={15} />
      </Link>
    </BrowserOnly>
  );
}
