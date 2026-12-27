"use client";

import NextError from "next/error";
import { useEffect } from "react";
import { reportFatalError } from "@/lib/monitoring/monitor";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    reportFatalError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
