import type { ReactNode } from "react";

/** The page for a wrong address or a crash. It uses the plain reference-page styles, which need no app state. */
export function ProblemPage({ kicker, title, children, actions }: {
  kicker: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="legal-page">
      <p className="legal-page-kicker">{kicker}</p>
      <h1>{title}</h1>
      <p className="legal-page-intro">{children}</p>
      <div className="problem-page-actions">{actions}</div>
    </main>
  );
}
