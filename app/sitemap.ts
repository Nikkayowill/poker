import type { MetadataRoute } from "next";
import { LEGAL_DOCUMENTS, legalDocumentPath } from "@/lib/legal/documents";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://stackchips.app";
  const now = new Date();
  const staticPages = ["/about", "/credits", "/help", "/how-to-play", "/rewards", "/store", "/stackdead"];
  const legalPages = [
    { path: "/legal", lastModified: now },
    { path: "/legal/delete-account", lastModified: now },
    ...Object.values(LEGAL_DOCUMENTS).map(({ slug, updated }) => ({
      path: legalDocumentPath(slug), lastModified: new Date(updated),
    })),
  ];

  return [
    { url: base, lastModified: now, changeFrequency: "weekly", priority: 1 },
    ...staticPages.map((path) => ({
      url: `${base}${path}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...legalPages.map(({ path, lastModified }) => ({
      url: `${base}${path}`,
      lastModified,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
