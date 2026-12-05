import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

const dynamicLoaders = vi.hoisted(() => [] as Array<() => Promise<unknown>>);

// Next.js resolves this marker package internally; it is not installed for plain Node.
vi.mock("server-only", () => ({}));
vi.mock("next/dynamic", () => ({
  // Records each lazy loader so the tests can run it, and renders nothing.
  default: (loader: () => Promise<unknown>) => {
    dynamicLoaders.push(loader);
    return () => null;
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  usePathname: () => "/",
}));
vi.mock("next/font/local", () => ({
  default: (options: { variable: string }) => ({ variable: options.variable.slice(2) }),
}));
vi.mock("../../src/features/solar-system/presentation/ambient-field.tsx", () => ({
  AmbientField: () => createElement("div", { "data-probe": "ambient" }),
}));
vi.mock("../../src/shell/site-header.tsx", () => ({
  SiteHeader: () => createElement("header", { "data-probe": "header" }),
}));
vi.mock("../../src/shell/site-footer.tsx", () => ({
  SiteFooter: (props: { assistantEnabled: boolean; analyticsEnabled: boolean }) =>
    createElement("footer", {
      "data-probe": "footer",
      "data-assistant": String(props.assistantEnabled),
      "data-analytics": String(props.analyticsEnabled),
    }),
}));
vi.mock("../../src/shell/page-motion.tsx", () => ({
  PageMotion: (props: { children: unknown }) => createElement("div", null, props.children as never),
}));
vi.mock("../../src/views/profile-json-ld.tsx", () => ({
  ProfileJsonLd: () => createElement("script", { "data-probe": "json-ld" }),
}));
vi.mock("../../src/features/assistant/presentation/assistant-host.tsx", () => ({
  AssistantHost: () => createElement("aside", { "data-probe": "assistant" }),
}));
vi.mock("../../src/features/analytics/entry.tsx", () => ({
  AnalyticsHost: (props: { endpoint: string }) =>
    createElement("aside", { "data-probe": "analytics", "data-endpoint": props.endpoint }),
}));
vi.mock("../../src/app/globals.css", () => ({}));

describe("Spanish catch-all route", () => {
  test("prerenders nothing and answers every unknown /es URL with the 404", async () => {
    const route = await import("../../src/app/es/[...path]/page.tsx");
    expect(route.generateStaticParams()).toEqual([]);
    expect(() => route.default()).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  test("the Spanish not-found page is noindex and rendered in Spanish", async () => {
    const page = await import("../../src/app/es/not-found.tsx");
    expect(page.metadata.robots).toEqual({ index: false, follow: true });
    expect(String(page.metadata.title)).not.toBe("");
    expect(renderToStaticMarkup(createElement(page.default))).toContain("<h1");
  });
});

describe("root layout", () => {
  const render = async (env: Record<string, string>) => {
    vi.resetModules();
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const { default: RootLayout } = await import("../../src/app/layout.tsx");
    const html = renderToStaticMarkup(
      createElement(RootLayout, null, createElement("p", null, "page")),
    );
    vi.unstubAllEnvs();
    return html;
  };

  test("renders the shell, the motion script and no optional hosts by default", async () => {
    const html = await render({ ASSISTANT_ENABLED: "false", ANALYTICS_ENABLED: "false" });
    expect(html).toContain('lang="en"');
    expect(html).toContain('data-probe="ambient"');
    expect(html).toContain("<main");
    expect(html).toContain("<p>page</p>");
    expect(html).toContain("localStorage.getItem(&quot;theme&quot;)".replace(/&quot;/g, '"'));
    expect(html).toContain("prefers-reduced-motion");
    expect(html).not.toContain('data-probe="assistant"');
    expect(html).not.toContain('data-probe="analytics"');
  });

  test("adds the assistant and analytics hosts when both are enabled", async () => {
    const html = await render({
      ASSISTANT_ENABLED: "true",
      ANALYTICS_ENABLED: "true",
      ANALYTICS_INGEST_URL: "https://127.0.0.1:3160/api/v1/analytics/events",
    });
    expect(html).toContain('data-probe="assistant"');
    expect(html).toContain('data-endpoint="https://127.0.0.1:3160/api/v1/analytics/events"');
    expect(html).toContain('data-assistant="true"');
  });
});

describe("lazy host entries", () => {
  test("the analytics and assistant hosts load their code on demand", async () => {
    vi.doUnmock("../../src/features/analytics/entry.tsx");
    vi.doUnmock("../../src/features/assistant/presentation/assistant-host.tsx");
    vi.resetModules();
    dynamicLoaders.length = 0;
    vi.doMock("../../src/features/analytics/adapters/analytics-host.tsx", () => ({
      AnalyticsHost: "analytics-module",
    }));
    vi.doMock("../../src/features/assistant/presentation/assistant-surface.tsx", () => ({
      AssistantSurface: "surface-module",
    }));
    const analytics = await import("../../src/features/analytics/entry.tsx");
    const assistant = await import("../../src/features/assistant/presentation/assistant-host.tsx");
    expect(renderToStaticMarkup(createElement(analytics.AnalyticsHost, { endpoint: "x" }))).toBe(
      "",
    );
    expect(renderToStaticMarkup(createElement(assistant.AssistantHost))).toBe("");
    const resolved = await Promise.all(dynamicLoaders.map((loader) => loader()));
    expect(resolved).toEqual(["analytics-module", "surface-module"]);
  });
});
