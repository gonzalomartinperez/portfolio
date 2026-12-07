import { type ComponentProps, createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { CollapsibleCatalogue } from "../../src/features/hero/presentation/collapsible-catalogue.tsx";

const html = renderToString(
  createElement(
    CollapsibleCatalogue,
    {
      id: "list",
      collapseLabel: "Show fewer",
      expandLabel: "Show all",
      preview: createElement("a", { href: "/preview" }, "preview"),
    } as ComponentProps<typeof CollapsibleCatalogue>,
    createElement("a", { href: "/full" }, "full"),
  ),
);

test("a native checkbox controls the list panel, with no client JavaScript", () => {
  expect(html).toMatch(/<input[^>]*type="checkbox"/);
  expect(html).toContain('id="list"');
  expect(html).toContain('aria-controls="list-panel"');
  expect(html).toContain('id="list-panel"');
  expect(html).toContain('for="list"');
});

test("the label carries both states and the curated preview and full list are rendered", () => {
  expect(html).toContain("Show all");
  expect(html).toContain("Show fewer");
  expect(html).toContain('href="/preview"');
  expect(html).toContain('href="/full"');
});

test("the checkbox starts unchecked, so a phone starts collapsed", () => {
  expect(html).not.toContain("checked");
});
