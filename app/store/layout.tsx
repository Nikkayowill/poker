import Link from "next/link";
import type { ReactNode } from "react";
import { BrowserOnly } from "@/components/shell/browser-only";

export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <BrowserOnly fallback={
      <main className="legal-page">
        <h1>Purchases are unavailable in this app</h1>
        <p>You can earn Gold by completing challenges.</p>
        <Link href="/challenges">View challenges</Link> · <Link href="/">Back to lobby</Link>
      </main>
    }>
      {children}
    </BrowserOnly>
  );
}
