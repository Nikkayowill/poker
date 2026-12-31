/**
 * Lets a browser keep the map's art between visits.
 *
 * Files under `public/` are served to be checked with the server every time: a returning player's browser asks about
 * each of the map's pictures and descriptions again, over a hundred requests, to be told that none has changed.
 *
 * At build time `next.config.ts` takes a short hash of every file under `public/stackacres-td` and hands the list to
 * the page. A file the map loads is asked for as `path?v=<its hash>`, and the server marks an answer to a request
 * carrying `v` as safe to keep for good. The address changes exactly when the file does, so a kept copy is never
 * stale, and a picture always matches the `.json` beside it. The path itself is unchanged: if the list is missing
 * (the dev server, a file added since) the file is asked for plainly and served as it always was.
 */
export type ArtVersions = Readonly<Record<string, string>>;

/** The folder the list covers, as the browser asks for it. */
export const VERSIONED_ART_ROOT = "/stackacres-td/";

function builtVersions(): ArtVersions {
  try {
    const parsed: unknown = JSON.parse(process.env.NEXT_PUBLIC_STACKACRES_ART_VERSIONS || "{}");
    return parsed && typeof parsed === "object" ? (parsed as ArtVersions) : {};
  } catch {
    return {};
  }
}

export const ART_VERSIONS: ArtVersions = builtVersions();

/** `url` with its file's hash on the end, or `url` as it was when there is no hash for it or it already has a query. */
export function versionedArt(url: string, versions: ArtVersions = ART_VERSIONS): string {
  if (!url.startsWith(VERSIONED_ART_ROOT) || url.includes("?") || url.includes("#")) return url;
  const hash = versions[url.slice(VERSIONED_ART_ROOT.length)];
  return hash ? `${url}?v=${hash}` : url;
}
