/** Snapshot matrix for the assistant widget state gallery (PF-M2-W; widget plan section 11). */
export const widgetThemes = ["dark", "light"] as const;
export const widgetLocales = ["en", "es"] as const;
export type WidgetTheme = (typeof widgetThemes)[number];
export type WidgetLocale = (typeof widgetLocales)[number];

export const widgetViewports = [
  { name: "320", width: 320, height: 568 },
  { name: "390", width: 390, height: 844 },
  { name: "568-landscape", width: 568, height: 320 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1920", width: 1920, height: 1080 },
] as const;

/** Portfolio states only: the product-answer state belongs to Pequeverso. */
export const launcherStates = [
  "launcher-idle",
  "launcher-hover",
  "launcher-focus",
  "launcher-pressed",
  "launcher-nudge",
  "launcher-unread",
  "launcher-loading",
  "launcher-disabled",
] as const;
export const panelStates = [
  "panel-empty",
  "panel-thinking",
  "panel-streaming",
  "panel-answer-sources",
  "panel-error-offline",
  "panel-error-interrupted",
  "panel-error-rate-limit",
  "panel-error-budget",
  "panel-error-provider",
  "panel-error-unavailable",
  "panel-error-expired",
  "panel-expanded",
  "panel-confirm-reset",
  "panel-minimized",
] as const;
export const widgetStates = [...launcherStates, ...panelStates] as const;
export type WidgetState = (typeof widgetStates)[number];

export interface WidgetCase {
  readonly name: string;
  readonly state: WidgetState;
  readonly theme: WidgetTheme;
  readonly viewport: (typeof widgetViewports)[number];
  readonly locale: WidgetLocale;
}

const caseName = (state: string, theme: string, viewport: string, locale: string) =>
  `${state}-${theme}-${viewport}-${locale}.png`;

function expand(
  states: readonly WidgetState[],
  viewports: readonly (typeof widgetViewports)[number][],
  locales: readonly WidgetLocale[],
): WidgetCase[] {
  return states.flatMap((state) =>
    widgetThemes.flatMap((theme) =>
      viewports.flatMap((viewport) =>
        locales.map((locale) => ({
          name: caseName(state, theme, viewport.name, locale),
          state,
          theme,
          viewport,
          locale,
        })),
      ),
    ),
  );
}

/** The unpruned cross product: 22 states x 2 themes x 7 viewports x 2 locales. */
export const fullWidgetMatrix = (): WidgetCase[] =>
  expand(widgetStates, widgetViewports, widgetLocales);

const anchorViewports = widgetViewports.filter(({ name }) => name === "390" || name === "1440");
/** States swept over every viewport and sampled in Spanish; the rest stay at the anchors. */
export const sweepStates: readonly WidgetState[] = [
  "launcher-idle",
  "panel-empty",
  "panel-answer-sources",
];

/**
 * Pruned matrix (the flake policy keeps pixel baselines few): every state at the two anchor
 * viewports in English, the sweep states at all seven viewports in English, and the sweep
 * states at the anchors in Spanish.
 */
export function prunedWidgetMatrix(): WidgetCase[] {
  const seen = new Set<string>();
  return [
    ...expand(widgetStates, anchorViewports, ["en"]),
    ...expand(sweepStates, widgetViewports, ["en"]),
    ...expand(sweepStates, anchorViewports, ["es"]),
  ].filter(({ name }) => !seen.has(name) && seen.add(name));
}
