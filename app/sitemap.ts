import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://stackchips.app";
  const now = new Date();
  const staticPages = ["/about", "/help", "/how-to-play", "/rewards", "/store", "/stackstrike"];
  const legalPages = ["/legal", "/legal/terms", "/legal/privacy", "/legal/gold-disclosure", "/legal/support", "/legal/disclaimer", "/legal/stackacres-refunds"];

  return [
    { url: base, lastModified: now, changeFrequency: "weekly", priority: 1 },
    ...staticPages.map((path) => ({
      url: `${base}${path}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...legalPages.map((path) => ({
      url: `${base}${path}`,
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
