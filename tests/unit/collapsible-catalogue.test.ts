// @vitest-environment jsdom
import { type ComponentProps, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { CollapsibleCatalogue } from "../../src/features/hero/presentation/collapsible-catalogue.tsx";
import { act, mount } from "../helpers/dom.ts";

function stubViewport(matches: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    listeners,
    change(next: boolean) {
      query.matches = next;
      act(() => {
        for (const listener of listeners) listener();
      });
    },
  };
}

const render = () =>
  mount(
    createElement(
      CollapsibleCatalogue,
      {
        collapseLabel: "Show fewer",
        expandLabel: "Show all",
        preview: createElement("a", { href: "/preview" }, "preview"),
      } as ComponentProps<typeof CollapsibleCatalogue>,
      createElement("a", { href: "/full" }, "full"),
    ),
  );

afterEach(() => vi.unstubAllGlobals());

describe("CollapsibleCatalogue", () => {
  test("on a phone the full list is collapsed and inert until the toggle opens it", () => {
    stubViewport(true);
    const view = render();
    const toggle = view.container.querySelector("button") as HTMLButtonElement;
    const panel = view.container.querySelector("button + div") as HTMLElement;
    expect(toggle.textContent).toBe("Show all");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.hasAttribute("inert")).toBe(true);

    act(() => toggle.click());
    expect(toggle.textContent).toBe("Show fewer");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hasAttribute("inert")).toBe(false);

    act(() => toggle.click());
    expect(panel.hasAttribute("inert")).toBe(true);
    view.unmount();
  });

  test("from 48rem up the list is never inert and follows the viewport", () => {
    const viewport = stubViewport(false);
    const view = render();
    const panel = view.container.querySelector("button + div") as HTMLElement;
    expect(panel.hasAttribute("inert")).toBe(false);
    viewport.change(true);
    expect(panel.hasAttribute("inert")).toBe(true);
    view.unmount();
    expect(viewport.listeners.size).toBe(0);
  });

  test("the server render is collapsed but never inert, so desktop is not blocked before hydration", () => {
    const html = renderToString(
      createElement(
        CollapsibleCatalogue,
        {
          collapseLabel: "Show fewer",
          expandLabel: "Show all",
          preview: createElement("a", { href: "/preview" }, "preview"),
        } as ComponentProps<typeof CollapsibleCatalogue>,
        createElement("a", { href: "/full" }, "full"),
      ),
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("inert");
  });
});
