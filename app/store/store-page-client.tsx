"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SupportPanel } from "@/components/store/support-panel";

export function StorePageClient() {
  return (
    <Suspense fallback={null}>
      <StorePageContent />
    </Suspense>
  );
}

function StorePageContent() {
  const table = useSearchParams().get("table") ?? undefined;
  return <SupportPanel gameId={table} />;
}
