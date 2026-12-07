// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const state = { pathname: "/" };
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

const { PageMotion } = await import("../../src/shell/page-motion.tsx");

const animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null }));

beforeEach(() => {
  state.pathname = "/";
  animate.mockClear();
  Element.prototype.animate = animate as never;
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("PageMotion", () => {
  test("never fades the first paint of a document, so the heading is not gated by opacity", () => {
    const view = mount(createElement(PageMotion, null, createElement("h1", null, "Name")));
    expect(animate).not.toHaveBeenCalled();
    view.unmount();
  });

  test("fades the page in after a client navigation", () => {
    const tree = () => createElement(PageMotion, null, createElement("h1", null, "Name"));
    const view = mount(tree());
    state.pathname = "/work";
    view.rerender(tree());
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]).toEqual([[{ opacity: 0.94 }, { opacity: 1 }], expect.anything()]);
    act(() => view.rerender(tree()));
    expect(animate).toHaveBeenCalledTimes(1);
    view.unmount();
  });
});
