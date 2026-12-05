import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

// Next.js resolves this marker package internally; it is not installed for plain Node.
vi.mock("server-only", () => ({}));
vi.mock("@content", async (importOriginal) => {
  const original = await importOriginal<typeof import("@content")>();
  return {
    ...original,
    getContent: (locale: Parameters<typeof original.getContent>[0]) => {
      const content = original.getContent(locale);
      const links = [
        { label: "Real", href: "https://github.com/gonzalomartinperez/portfolio" },
        { label: "Fake", href: "https://github.com.evil.example/x" },
        { label: "Userinfo", href: "https://github.com@evil.example/x" },
      ];
      return { ...content, filomena: { ...content.filomena, links } };
    },
  };
});

const { WorkView } = await import("../../src/views/work-view.tsx");

describe("WorkView GitHub links", () => {
  test("renders only links whose hostname is GitHub", () => {
    const html = renderToStaticMarkup(createElement(WorkView, { locale: "en" }));
    expect(html).toContain("https://github.com/gonzalomartinperez/portfolio");
    expect(html).not.toContain("github.com.evil.example");
    expect(html).not.toContain("github.com@evil.example");
  });
});
