import type { ImgHTMLAttributes } from "react";
import clsx from "clsx";

const ART = {
  title: { src: "/stackstrike/logo.webp", width: 771, height: 295 },
  wordmark: { src: "/stackstrike/wordmark.webp", width: 356, height: 138 },
} as const;

export type StackDeadLogoVariant = keyof typeof ART;

export function StackDeadLogo({
  variant = "wordmark",
  className,
  alt = "StackDead",
  ...rest
}: { variant?: StackDeadLogoVariant } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height">) {
  const art = ART[variant];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fixed art at a known size; next/image would resample it
    <img
      src={art.src}
      width={art.width}
      height={art.height}
      alt={alt}
      decoding="async"
      draggable={false}
      className={clsx("stackdead-logo", className)}
      {...rest}
    />
  );
}
