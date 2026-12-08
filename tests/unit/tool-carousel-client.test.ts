// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ToolCarouselClient } from "../../src/features/tool-carousel/presentation/tool-carousel-client.tsx";
import { act, mount } from "../helpers/dom.ts";

const rows = [
  [
    { id: "a", name: "Alpha", icon: undefined, category: "language" },
    { id: "b", name: "Beta", icon: undefined, category: "language" },
  ],
  [{ id: "c", name: "Gamma", icon: undefined, category: "language" }],
];

const featured = [rows[0][0]];

let callbacks: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
const visible = (entries: { isIntersecting: boolean }[]) => {
  for (const callback of callbacks) callback(entries);
};
let frames: FrameRequestCallback[] = [];
let time = 0;

function stubBrowser(reduced: boolean) {
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  const media = { matches: reduced, addEventListener() {}, removeEventListener() {} };
  vi.stubGlobal("matchMedia", (query: string) => ({
    ...media,
    matches: query.includes("prefers-reduced-motion") ? reduced : false,
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (typeof callbacks)[number]) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
}

function runFrame(ms: number) {
  const pending = frames;
  frames = [];
  time += ms;
  act(() => {
    for (const callback of pending) callback(time);
  });
}

function mountCarousel() {
  const view = mount(createElement(ToolCarouselClient, { locale: "en", rows, featured }));
  for (const item of view.container.querySelectorAll<HTMLElement>("[data-tool-id]")) {
    Object.defineProperty(item, "offsetWidth", { value: 100, configurable: true });
    Object.defineProperty(item, "offsetLeft", { value: 0, configurable: true });
  }
  return view;
}

describe("ToolCarouselClient native motion", () => {
  beforeEach(() => {
    frames = [];
    callbacks = [];
    time = 0;
  });
  afterEach(() => vi.unstubAllGlobals());

  test("tiles translate only while the row is on screen and clear when it leaves", () => {
    stubBrowser(false);
    const view = mountCarousel();
    const row = view.container.querySelector<HTMLElement>("[data-tool-row]");
    const tile = view.container.querySelector<HTMLElement>("[data-tool-id]");
    expect(row?.dataset.motion).toBe("paused");
    act(() => visible([{ isIntersecting: true }]));
    expect(row?.dataset.motion).toBe("running");
    runFrame(16);
    runFrame(500);
    expect(tile?.style.transform).toMatch(/^translate3d\(/);
    expect(tile?.style.transform).not.toBe("translate3d(0px,0,0)");
    act(() => visible([{ isIntersecting: false }]));
    expect(row?.dataset.motion).toBe("paused");
    expect(frames).toHaveLength(0);
    view.unmount();
  });

  test("the pause button stops the animation loop", () => {
    stubBrowser(false);
    const view = mountCarousel();
    act(() => visible([{ isIntersecting: true }]));
    const button = view.container.querySelector<HTMLButtonElement>("button");
    act(() => button?.click());
    expect(button?.getAttribute("aria-pressed")).toBe("true");
    expect(view.container.querySelector<HTMLElement>("[data-tool-row]")?.dataset.motion).toBe(
      "paused",
    );
    expect(frames).toHaveLength(0);
    view.unmount();
  });

  test("the debug hook seeks only while paused and only when enabled", () => {
    stubBrowser(false);
    window.history.pushState({}, "", "/?carouselDebug=1");
    const view = mountCarousel();
    const row = view.container.querySelector<HTMLElement>("[data-tool-row]") as HTMLElement & {
      setCarouselDebugProgress?: (cycles: number) => void;
    };
    const tile = view.container.querySelector<HTMLElement>("[data-tool-id]");
    expect(typeof row.setCarouselDebugProgress).toBe("function");
    row.setCarouselDebugProgress?.(0.25);
    expect(tile?.style.transform).toMatch(/^translate3d\(-?\d/);
    row.setCarouselDebugProgress?.(Number.NaN);
    view.unmount();
    expect(row.setCarouselDebugProgress).toBeUndefined();
    window.history.pushState({}, "", "/");
  });

  test("reduced motion renders static rows without a loop or pause control", () => {
    stubBrowser(true);
    const view = mountCarousel();
    const row = view.container.querySelector<HTMLElement>("[data-tool-row]");
    act(() => visible([{ isIntersecting: true }]));
    expect(row?.dataset.motion).toBe("static");
    expect(view.container.querySelector("button")).toBeNull();
    expect(frames).toHaveLength(0);
    expect(view.container.querySelector<HTMLElement>("[data-tool-id]")?.style.transform).toBe("");
    view.unmount();
  });

  test("reduced motion shows the featured brands and keeps every tool in a closed disclosure", () => {
    stubBrowser(true);
    const view = mountCarousel();
    const all = view.container.querySelector("details[data-tool-all]") as HTMLDetailsElement;
    expect(all.open).toBe(false);
    expect(all.querySelector("summary")?.textContent).toBe("Show all tools (3)");
    expect(all.querySelectorAll("[data-tool-id]")).toHaveLength(3);
    const chips = view.container.querySelectorAll("[data-featured-id]");
    expect([...chips].map((chip) => chip.textContent)).toEqual(["Alpha"]);
    // Featured chips are plain text, not links: they add no tab stops.
    expect(
      view.container.querySelectorAll("ul[aria-label='Featured technologies'] a"),
    ).toHaveLength(0);
    view.unmount();
  });

  test("with motion allowed there is no disclosure", () => {
    stubBrowser(false);
    const view = mountCarousel();
    expect(view.container.querySelector("details")).toBeNull();
    expect(view.container.querySelector("[data-featured-id]")).toBeNull();
    view.unmount();
  });
});
