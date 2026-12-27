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
  fallback: ["ui-monospace", "monospace"],
});
