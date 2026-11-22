/**
 * Per-route policy for the decorative solar scene (PF-D1).
 *
 * `live` routes run the WebGL scene; every other route, including the 404, shows a rendered
 * per-theme poster, so reading pages create no WebGL context and download no solar texture.
 * The policy is an allowlist so an unknown path is a poster route by default.
 */
export type SceneMode = "live" | "poster";

const liveRoutes: readonly RegExp[] = [
  /^\/$/,
  /^\/stack$/,
  /^\/work(?:\/[^/]+)?$/,
  /^\/assistant$/,
];
/** Spanish is the only prefixed locale; English is served without a prefix (config/locales.ts). */
const localePrefix = /^\/es(?=\/|$)/;

/** Strips the locale prefix and any trailing slash: `/es/work/` becomes `/work`. */
export function scenePath(pathname: string | null): string {
  const path = (pathname ?? "/").replace(localePrefix, "").replace(/\/+$/, "");
  return path === "" ? "/" : path;
}

export function sceneModeFor(pathname: string | null): SceneMode {
  const path = scenePath(pathname);
  return liveRoutes.some((route) => route.test(path)) ? "live" : "poster";
}

/** The hero sphere is the one animating context on Home; a phone keeps the solar field still. */
export const heroOwnsMotion = (pathname: string | null) => scenePath(pathname) === "/";

/** Matches the engine's compact layout breakpoint (640 px). */
export const compactSceneQuery = "(max-width: 639.98px)";
