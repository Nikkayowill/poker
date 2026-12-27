"use client";

import { useCallback, useState } from "react";

export function useClipboardCopy(resetAfterMs = 1800) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

  const copy = useCallback(async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      window.setTimeout(() => {
        setCopiedValue((current) => (current === value ? null : current));
      }, resetAfterMs);
    } catch {
    }
  }, [resetAfterMs]);

  return { copiedValue, copy };
}
