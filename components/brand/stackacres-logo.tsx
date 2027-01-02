import type { ImgHTMLAttributes } from "react";
import clsx from "clsx";
import { STACKACRES_SITE_ART } from "@/lib/stackacres/site";

const ART = {
  wordmark: { src: "/brand/stackacres/wordmark.png", width: 186, height: 36 },
  stacked: { src: "/brand/stackacres/lockup-stacked.png", width: 186, height: 67 },
  /** The stacked logo of the farm's own address. */
  site: STACKACRES_SITE_ART.stacked,
  row: { src: "/brand/stackacres/lockup-row.png", width: 231, height: 37 },
  badge: { src: "/brand/stackacres/badge.png", width: 72, height: 72 },
  harvest: { src: "/brand/stackacres/harvest.webp", width: 1080, height: 360 },
  title: { src: "/brand/stackacres/title.webp", width: 431, height: 76 },
  emblem: { src: "/brand/stackacres/emblem.webp", width: 256, height: 256 },
} as const;

type StackAcresLogoVariant = keyof typeof ART;

export function StackAcresLogo({
  variant = "wordmark",
  className,
  alt = "StackAcres",
  ...rest
}: { variant?: StackAcresLogoVariant } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height">) {
  const art = ART[variant];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a few KB of pixel art; next/image would resample it
    <img
      src={art.src}
      width={art.width}
      height={art.height}
      alt={alt}
      decoding="async"
      className={clsx("stackacres-logo", className)}
      {...rest}
    />
  );
}
