import type { Metadata } from "next";
import Link from "next/link";
import { ProblemPage } from "@/components/shell/problem-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <ProblemPage
      kicker="404"
      title="That page isn’t here."
      actions={<Link className="floor-play" href="/">Go to the home page</Link>}
    >
      The link may be old, or the address may have a typo in it.
    </ProblemPage>
  );
}
