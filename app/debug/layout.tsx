import type { ReactNode } from "react";
import { notFound } from "next/navigation";

/** Preview pages for local work only. */
export default function LocalOnlyLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
