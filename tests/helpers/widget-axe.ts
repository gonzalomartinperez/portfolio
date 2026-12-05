import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const widgetAxeTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;
export const blockingImpacts: ReadonlySet<string> = new Set(["serious", "critical"]);

export type AxeViolation = { readonly id: string; readonly impact?: string | null };

/** Violations that fail the widget acceptance bar: serious or critical only. */
export const blockingViolations = <T extends AxeViolation>(violations: readonly T[]): T[] =>
  violations.filter((violation) => violation.impact && blockingImpacts.has(violation.impact));

/** Scan the widget subtree (default `#portfolio-assistant`) and assert 0 serious or critical. */
export async function expectWidgetAccessible(page: Page, selector = "#portfolio-assistant") {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags([...widgetAxeTags])
    .analyze();
  expect(
    blockingViolations(results.violations).map(({ id, nodes }) => ({ id, nodes: nodes.length })),
  ).toEqual([]);
}
