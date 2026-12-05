import { expect, type Locator } from "@playwright/test";

/** Waits until React has hydrated the element, so typing or clicking reaches its handlers. */
export async function hydrated(locator: Locator) {
  await expect
    .poll(() =>
      locator.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
}
