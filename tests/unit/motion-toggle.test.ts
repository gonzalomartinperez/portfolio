// @vitest-environment jsdom
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setStoredMotionPaused } from "../../src/shared/motion/motion-preference.ts";
import { MotionToggle } from "../../src/shell/motion-toggle.tsx";
import { act, mount } from "../helpers/dom.ts";

function stubMatchMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", () => media);
  return {
    change(next: boolean) {
      media.matches = next;
      act(() => {
        for (const listener of listeners) listener();
      });
    },
    listeners,
  };
}

describe("MotionToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.motion;
  });
  afterEach(() => vi.unstubAllGlobals());

  test("starts running and pauses on click, persisting the choice", () => {
    stubMatchMedia(false);
    const view = mount(createElement(MotionToggle, { label: "Pause motion" }));
    const button = view.container.querySelector("button") as HTMLButtonElement;
    expect(button.getAttribute("aria-label")).toBe("Pause motion");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(document.documentElement.dataset.motion).toBe("running");

    act(() => button.click());
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.dataset.motion).toBe("paused");
    expect(window.localStorage.getItem("motion")).toBe("paused");

    act(() => button.click());
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(window.localStorage.getItem("motion")).toBeNull();
    view.unmount();
  });

  test("restores a stored pause on first render", () => {
    stubMatchMedia(false);
    window.localStorage.setItem("motion", "paused");
    const view = mount(createElement(MotionToggle, { label: "Pause motion" }));
    expect(view.container.querySelector("button")?.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.dataset.motion).toBe("paused");
    view.unmount();
  });

  test("a system reduced-motion setting wins, disables the button and reacts to changes", () => {
    const media = stubMatchMedia(true);
    const view = mount(createElement(MotionToggle, { label: "Pause motion" }));
    const button = view.container.querySelector("button") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");

    media.change(false);
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(document.documentElement.dataset.motion).toBe("running");
    view.unmount();
    expect(media.listeners.size).toBe(0);
  });

  test("setStoredMotionPaused survives storage that throws", () => {
    stubMatchMedia(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => setStoredMotionPaused(true)).not.toThrow();
    const view = mount(createElement(MotionToggle, { label: "x" }));
    expect(view.container.querySelector("button")?.getAttribute("aria-pressed")).toBe("false");
    view.unmount();
    vi.restoreAllMocks();
  });

  test("another tab changing the stored choice updates the button through the storage event", () => {
    stubMatchMedia(false);
    const view = mount(createElement(MotionToggle, { label: "Pause motion" }));
    const button = view.container.querySelector("button") as HTMLButtonElement;
    expect(button.getAttribute("aria-pressed")).toBe("false");
    window.localStorage.setItem("motion", "paused");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "motion" }));
    });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    view.unmount();
  });

  test("subscribes to the media query and storage under their real event names", () => {
    const added: string[] = [];
    const removed: string[] = [];
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: (name: string) => added.push(`media:${name}`),
      removeEventListener: (name: string) => removed.push(`media:${name}`),
    }));
    const windowAdd = vi.spyOn(window, "addEventListener");
    const windowRemove = vi.spyOn(window, "removeEventListener");
    const view = mount(createElement(MotionToggle, { label: "x" }));
    expect(added).toContain("media:change");
    expect(windowAdd.mock.calls.map(([name]) => name)).toContain("storage");
    view.unmount();
    expect(removed).toContain("media:change");
    expect(windowRemove.mock.calls.map(([name]) => name)).toContain("storage");
  });

  test("server rendering always starts unpaused so hydration matches", () => {
    stubMatchMedia(true);
    window.localStorage.setItem("motion", "paused");
    const html = renderToString(createElement(MotionToggle, { label: "Pause motion" }));
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toMatch(/\sdisabled=""/);
  });
});
