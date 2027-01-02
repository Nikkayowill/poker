import Link from "next/link";
import { Fragment } from "react";
import { LEGAL_DOCUMENTS, legalDocumentPath, type LegalDocumentSlug } from "@/lib/legal/documents";
import { BrowserOnly } from "@/components/shell/browser-only";

const related: Record<LegalDocumentSlug, LegalDocumentSlug[]> = {
  terms_of_service: ["privacy_policy", "stackacres_refund_policy", "gold_disclosure", "support_disclosure"],
  privacy_policy: ["terms_of_service", "support_disclosure"],
  gold_disclosure: ["terms_of_service", "support_disclosure"],
  support_disclosure: ["gold_disclosure", "stackacres_refund_policy"],
  app_disclaimer: ["terms_of_service", "privacy_policy"],
  stackacres_refund_policy: ["terms_of_service", "gold_disclosure", "support_disclosure"],
};

export function LegalPage({ slug }: { slug: LegalDocumentSlug }) {
  const document = LEGAL_DOCUMENTS[slug];
  const updated = new Date(document.updated).toLocaleDateString("en-CA", { dateStyle: "long", timeZone: "UTC" });

  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Legal</p>
          <h1>{document.title}</h1>
          <p className="legal-page-meta">
            Version {document.version} · Updated <time dateTime={document.updated}>{updated}</time>
          </p>
        </div>
        <Link className="legal-page-back" href="/legal">All legal documents</Link>
      </header>

      <article className="legal-page-document info-page-section">
        {document.body.map((paragraph, index) => (
          <Fragment key={index}>
            {document.headings[index] && <h2>{document.headings[index]}</h2>}
            <p>{paragraph}</p>
          </Fragment>
        ))}
        {slug === "privacy_policy" && <Link href="/legal/delete-account">Request account deletion</Link>}
        {slug === "stackacres_refund_policy" && (
          <a href="mailto:support@stackchips.app?subject=StackAcres%20refund">Request a StackAcres refund by email</a>
        )}
        {slug === "support_disclosure" && (
          <BrowserOnly><Link href="/store">Manage monthly support</Link></BrowserOnly>
        )}
      </article>

      <footer className="legal-page-footer">
        {related[slug].map((other) => (
          <Link key={other} href={legalDocumentPath(other)}>{LEGAL_DOCUMENTS[other].title}</Link>
        ))}
        <Link href="/help">Help</Link>
        <Link href="/">Back to StackChips</Link>
        <a href="mailto:support@stackchips.app">Contact support</a>
      </footer>
    </main>
  );
}
