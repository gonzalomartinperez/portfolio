import { test } from "@playwright/test";
import { prunedWidgetMatrix, widgetStates } from "./widget-matrix";

// PF-M2-W: snapshot matrix for the dev-only state gallery (widget plan section 11).
// Skipped on purpose: the gallery route does not exist. It must be a dev-only page that 404s
// unless NEXT_PUBLIC_DESIGN_GALLERY is set at build time, registered in the architecture
// policy, and verified with a build; M2 cannot add that safely, so PF-M5-W creates it and
// removes the skip. One test per state; each iterates its pruned cases (theme x viewport x locale).
const galleryExists = false;

test.describe("@widget state gallery snapshots", () => {
  test.skip(
    !galleryExists,
    "PF-M5-W: the dev-only state gallery (NEXT_PUBLIC_DESIGN_GALLERY) does not exist yet",
  );

  for (const state of widgetStates) {
    test(`${state} matches its baselines`, async ({ page }) => {
      for (const item of prunedWidgetMatrix().filter((entry) => entry.state === state)) {
        await page.setViewportSize(item.viewport);
        // PF-M5-W: open `/design-gallery?state=${state}&theme=${item.theme}&locale=${item.locale}`,
        // freeze animations, await document.fonts.ready, mask canvas, then
        // expect(page).toHaveScreenshot(item.name, { maxDiffPixelRatio: 0.01 }).
      }
    });
  }
});
