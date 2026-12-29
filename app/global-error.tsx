"use client";

import "./globals.css";
import { CrashPage } from "@/components/shell/crash-page";

/** Replaces the root layout when the layout itself throws, so it brings its own document and styles. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong</title>
        <CrashPage {...props} />
      </body>
    </html>
  );
}
