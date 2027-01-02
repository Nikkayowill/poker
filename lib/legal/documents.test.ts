import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LegalIndexPage from "@/app/legal/page";
import DeleteAccountPage from "@/app/legal/delete-account/page";
import sitemap from "@/app/sitemap";
import { AboutPage } from "@/components/info/about-page";
import { CreditsPage } from "@/components/info/credits-page";
import { HelpPage } from "@/components/info/help-page";
import { HowToPlayPage } from "@/components/info/how-to-play-page";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS, legalDocumentPath } from "./documents";

const documents = Object.values(LEGAL_DOCUMENTS);
const index = renderToStaticMarkup(createElement(LegalIndexPage));
const paths = sitemap().map(({ url }) => new URL(url).pathname);

describe("public documents", () => {
  it.each(documents)("publishes $title with its checkout summary and revision", (doc) => {
    const path = legalDocumentPath(doc.slug);
    expect(index).toContain(`href="${path}"`);
    expect(paths.filter((item) => item === path)).toHaveLength(1);
    const html = renderToStaticMarkup(createElement(LegalPage, { slug: doc.slug }));
    expect(html).toContain(`<h1>${doc.title}</h1>`);
    expect(html).toContain(`Version ${doc.version}`);
    expect(html).toContain(`dateTime="${doc.updated}"`);
    expect(html).toContain(renderToStaticMarkup(createElement("p", null, doc.body[0])));
    expect(html.match(/<h2>/g)?.length).toBeGreaterThan(1);
  });

  it("links to existing routes, downloads and guide sections", () => {
    const pages = [
      index,
      ...[DeleteAccountPage, AboutPage, CreditsPage, HelpPage, HowToPlayPage]
        .map((page) => renderToStaticMarkup(createElement(page))),
      ...documents.map(({ slug }) => renderToStaticMarkup(createElement(LegalPage, { slug }))),
    ];
    expect(index).toContain('href="/legal/delete-account"');
    expect(paths).toContain("/legal/delete-account");
    for (const html of pages) {
      for (const [, href] of html.matchAll(/href="([/#][^"]*)"/g)) {
        if (href.startsWith("#")) {
          expect(html).toContain(`id="${href.slice(1)}"`);
        } else {
          expect([`app${href}/page.tsx`, `app/(lobby)${href}/page.tsx`, `public${href}`].some(existsSync), href).toBe(true);
        }
      }
    }
  });
});
