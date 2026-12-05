/** Single source of truth for the pixel-baseline matrix (PF-M2-5); counted by a unit test. */
export const themes = ["dark", "light"] as const;
export type VisualTheme = (typeof themes)[number];

export interface VisualRoute {
  readonly slug: string;
  readonly path: string;
  /** Long or lazily loaded pages are captured above the fold to stay deterministic. */
  readonly fullPage: boolean;
  /** Extra widths beyond the two standard ones. */
  readonly extraWidths: readonly number[];
}

export const standardWidths = [390, 1280] as const;
export const reducedMotionWidth = 1280;
export const reducedMotionTheme: VisualTheme = "dark";

export const visualRoutes: readonly VisualRoute[] = [
  { slug: "home", path: "/", fullPage: false, extraWidths: [320, 768, 1920] },
  { slug: "work", path: "/work", fullPage: false, extraWidths: [] },
  {
    slug: "case-filomena",
    path: "/work/filomena",
    fullPage: false,
    extraWidths: [],
  },
  { slug: "about", path: "/about", fullPage: true, extraWidths: [] },
  { slug: "cv", path: "/cv", fullPage: true, extraWidths: [] },
  { slug: "stack", path: "/stack", fullPage: false, extraWidths: [] },
  {
    slug: "not-found",
    path: "/visual-baseline-missing",
    fullPage: true,
    extraWidths: [],
  },
  { slug: "es-home", path: "/es", fullPage: false, extraWidths: [] },
  { slug: "es-work", path: "/es/work", fullPage: false, extraWidths: [] },
];

export interface VisualCase {
  readonly name: string;
  readonly route: VisualRoute;
  readonly theme: VisualTheme;
  readonly width: number;
  readonly reducedMotion: boolean;
}

export const viewportHeight = (width: number) => (width < 700 ? 844 : width < 1400 ? 800 : 1080);

export function visualCases(): VisualCase[] {
  const cases: VisualCase[] = [];
  for (const route of visualRoutes) {
    for (const theme of themes) {
      for (const width of [...standardWidths, ...route.extraWidths]) {
        cases.push({
          name: `${route.slug}-${theme}-${width}.png`,
          route,
          theme,
          width,
          reducedMotion: false,
        });
      }
    }
    cases.push({
      name: `${route.slug}-${reducedMotionTheme}-${reducedMotionWidth}-reduced.png`,
      route,
      theme: reducedMotionTheme,
      width: reducedMotionWidth,
      reducedMotion: true,
    });
  }
  return cases;
}
