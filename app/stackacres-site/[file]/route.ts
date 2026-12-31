import { STACKACRES_DESCRIPTION, STACKACRES_SITE_ART, STACKACRES_SITE_ORIGIN } from "@/lib/stackacres/site";

/** Served as /robots.txt, /sitemap.xml and /manifest.webmanifest at the farm's own address (lib/stackacres/site.ts). */
const FILES: Record<string, { type: string; body: string }> = {
  "robots.txt": {
    type: "text/plain; charset=utf-8",
    body: `User-Agent: *\nAllow: /\nDisallow: /api/\nDisallow: /auth/\n\nSitemap: ${STACKACRES_SITE_ORIGIN}/sitemap.xml\n`,
  },
  "sitemap.xml": {
    type: "application/xml; charset=utf-8",
    body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${STACKACRES_SITE_ORIGIN}/</loc></url>\n</urlset>\n`,
  },
  "manifest.webmanifest": {
    type: "application/manifest+json",
    body: JSON.stringify({
      id: "/",
      name: "StackAcres",
      short_name: "StackAcres",
      description: STACKACRES_DESCRIPTION,
      start_url: "/",
      scope: "/",
      display: "standalone",
      // The whole screen on Android, status bar and all. A browser that does not know this uses `display`.
      display_override: ["fullscreen", "standalone"],
      orientation: "landscape",
      background_color: "#241530",
      theme_color: "#150a2b",
      icons: [
        { src: STACKACRES_SITE_ART.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: STACKACRES_SITE_ART.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: STACKACRES_SITE_ART.maskable, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
  },
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(FILES).map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { type, body } = FILES[(await params).file];
  return new Response(body, { headers: { "Content-Type": type } });
}
