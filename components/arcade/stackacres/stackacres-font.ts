import localFont from "next/font/local";

export const stackAcresDisplay = localFont({
  src: "../../../app/fonts/baloo2-latin-variable.woff2",
  weight: "400 800",
  style: "normal",
  display: "swap",
  variable: "--font-sa-display",
  fallback: [
    "ui-rounded",
    "SF Pro Rounded",
    "Segoe UI Variable Display",
    "Nunito",
    "system-ui",
    "sans-serif",
  ],
});

export const stackAcresPixel = localFont({
  src: "../../../app/fonts/pixelify-sans-latin-variable.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-sa-pixel",
  // Letters only. This font's 2 and 5 pass for an 8, so numbers and signs come from the next font in
  // --sa-font-pixel. No fallback here, or it would catch them first.
  declarations: [{ prop: "unicode-range", value: "U+0041-005A, U+0061-007A, U+00C0-024F" }],
  adjustFontFallback: false,
  fallback: [],
});
