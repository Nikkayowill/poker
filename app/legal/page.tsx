import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCUMENTS, legalDocumentPath } from "@/lib/legal/documents";

export const metadata: Metadata = {
  title: "Legal · StackChips",
  description: "Privacy, account deletion, terms, Gold, monthly support and StackAcres refunds.",
};

export default function LegalIndexPage() {
  return (
    <main className="legal-page legal-index">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Legal</p>
          <h1>Legal and privacy</h1>
          <p className="legal-page-intro">
            Find the policies for StackChips, StackAcres and StackDead. For sign-in, saves or billing, visit <Link href="/help">Help</Link>.
          </p>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <nav className="legal-document-list" aria-label="Legal documents">
        {Object.values(LEGAL_DOCUMENTS).map((document) => {
          const { slug } = document;
          return (
            <Link className="legal-document-link" href={legalDocumentPath(slug)} key={slug}>
              <span>
                <strong>{document.title}</strong>
                <small>Version {document.version}</small>
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          );
        })}
        <Link className="legal-document-link" href="/legal/delete-account">
          <span>
            <strong>Delete your account</strong>
            <small>What gets deleted and how to submit a request</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      </nav>
    </main>
  );
}
