// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: Record<string, unknown> & { children?: unknown }) =>
    createElement("a", props as object, children as never),
}));

const { SiteHeader } = await import("../../src/shell/site-header.tsx");

let headerHeight = 100;
const observers: {
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  notify: () => void;
}[] = [];

beforeEach(() => {
  headerHeight = 100;
  observers.length = 0;
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => headerHeight);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(private readonly callback: () => void) {
        observers.push({
          observe: this.observe,
          disconnect: this.disconnect,
          notify: this.callback,
        });
      }
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const header = (container: HTMLElement) => container.querySelector("header") as HTMLElement;

describe("SiteHeader pinning", () => {
  test("stays pinned while it covers a small part of the viewport", () => {
    const view = mount(createElement(SiteHeader));
    expect(header(view.container).dataset.pinned).toBe("true");
    view.unmount();
  });

  test("stops pinning when it covers too much, and pins again when it shrinks", () => {
    const view = mount(createElement(SiteHeader));
    headerHeight = 591;
    act(() => observers[0]?.notify());
    expect(header(view.container).dataset.pinned).toBe("false");
    headerHeight = 120;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(header(view.container).dataset.pinned).toBe("true");
    view.unmount();
  });

  test("observes the header and stops observing when it unmounts", () => {
    const view = mount(createElement(SiteHeader));
    expect(observers[0]?.observe).toHaveBeenCalledWith(header(view.container));
    view.unmount();
    expect(observers[0]?.disconnect).toHaveBeenCalled();
  });

  test("works without ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const view = mount(createElement(SiteHeader));
    expect(header(view.container).dataset.pinned).toBe("true");
    view.unmount();
  });
});

describe("SiteHeader skip links", () => {
  test("Home offers a skip to projects link before the skip to content link", () => {
    const view = mount(
      createElement(SiteHeader, {
        skipToProjects: { en: "Skip to projects", es: "Ir a los proyectos" },
      }),
    );
    const links = [...view.container.querySelectorAll("a.skip-link")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#projects", "#main"]);
    expect(links[0].textContent).toBe("Skip to projects");
    view.unmount();
  });

  test("pages without the prop keep only the skip to content link", () => {
    const view = mount(createElement(SiteHeader));
    expect(view.container.querySelectorAll("a.skip-link")).toHaveLength(1);
    view.unmount();
  });
});
