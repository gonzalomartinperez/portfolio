import localFont from "next/font/local";

/**
 * Defined once and imported where needed: every call to a font loader creates another
 * self-hosted instance. Two variable Latin woff2 files live in `public/fonts/` (OFL, see
 * NOTICE.md); the font budget test keeps them at two families and 100 KB in total.
 */

export const sans = localFont({
  src: "../../public/fonts/inter-tight-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: "Arial",
  variable: "--font-sans",
});

export const mono = localFont({
  src: "../../public/fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  display: "swap",
  adjustFontFallback: false,
  variable: "--font-mono",
});

export const fontClassName = `${sans.variable} ${mono.variable}`;
