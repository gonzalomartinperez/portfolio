import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, ...props }: Record<string, unknown> & { children?: unknown }) =>
    createElement("a", props as object, children as never),
}));

const { TechConstellation } = await import(
  "../../src/features/hero/presentation/tech-constellation.tsx"
);
const { mobileCatalogueIds } = await import("../../src/features/hero/domain/mobile-catalogue.ts");

const render = (locale: "en" | "es") =>
  renderToString(createElement(TechConstellation, { heading: "Heading", note: "Note", locale }));

describe("TechConstellation on a phone", () => {
  test("offers the curated brands first and the full list behind a toggle", () => {
    const html = render("en");
    const preview = html.match(/<ul[^>]*aria-label="Featured technologies"[\s\S]*?<\/ul>/);
    expect(preview?.[0].match(/href="\/stack#tech-/g)).toHaveLength(mobileCatalogueIds.length);
    expect(html).toMatch(/Show all \d+ technologies/);
    expect(html).toContain('href="/stack#tech-langgraph"');
  });

  test("the Spanish page carries Spanish labels", () => {
    const html = render("es");
    expect(html).toMatch(/Ver las \d+ tecnologías/);
    expect(html).toContain('aria-label="Tecnologías destacadas"');
    expect(html).toContain("/es/stack#tech-");
  });
});
