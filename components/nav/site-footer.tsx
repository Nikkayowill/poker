"use client";

import Link from "next/link";
import { tapSound } from "@/lib/audio/ui-sounds";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav className="site-footer-links" aria-label="More about StackChips">
        <Link href="/how-to-play" onClick={tapSound}>How to Play</Link>
        <Link href="/rewards" onClick={tapSound}>Rewards</Link>
        <Link href="/achievements" onClick={tapSound}>Achievements</Link>
        <Link href="/help" onClick={tapSound}>Help</Link>
        <Link href="/about" onClick={tapSound}>About</Link>
        <Link href="/credits" onClick={tapSound}>Credits</Link>
        <Link href="/legal" onClick={tapSound}>Legal</Link>
      </nav>
      <p className="site-footer-meta">
        © {new Date().getFullYear()} StackChips · Gold is an in-app currency with no cash value.
      </p>
    </footer>
  );
}
