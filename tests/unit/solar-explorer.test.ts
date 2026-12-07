// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SolarExplorer } from "../../src/features/solar-system/presentation/solar-explorer.tsx";
import {
  setSolarReady,
  solarExplorerSnapshot,
} from "../../src/features/solar-system/presentation/solar-explorer-state.ts";
import { act, mount } from "../helpers/dom.ts";

describe("SolarExplorer lazy dialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("renders only the trigger until it is used, then opens and closes the dialog", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    window.scrollTo = vi.fn();
    const view = mount(createElement(SolarExplorer, { locale: "es" }));
    const trigger = view.container.querySelector<HTMLButtonElement>("[data-solar-explore]");
    expect(trigger?.textContent).toBe("Explorar el sistema solar");
    expect(document.querySelector("[role=dialog]")).toBeNull();
    act(() => trigger?.click());
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).not.toBeNull());
    expect(document.body.textContent).toContain("Una pausa para explorar");
    const close = document.querySelector<HTMLButtonElement>(
      "button[aria-label='Volver al portfolio']",
    );
    act(() => close?.click());
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    expect(window.scrollTo).toHaveBeenCalled();
    view.unmount();
  });

  test("the dock steps through bodies, zooms, rotates and resets once the scene is ready", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    vi.stubGlobal("requestAnimationFrame", () => 1);
    window.scrollTo = vi.fn();
    const view = mount(createElement(SolarExplorer, { locale: "en" }));
    act(() => view.container.querySelector<HTMLButtonElement>("[data-solar-explore]")?.click());
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).not.toBeNull());
    expect(document.querySelector("[role=status]")).not.toBeNull();
    act(() => setSolarReady(true));
    const press = (name: string) =>
      act(() => document.querySelector<HTMLButtonElement>(`button[aria-label='${name}']`)?.click());
    press("Next body");
    expect(solarExplorerSnapshot().selected).toBe("sun");
    press("Next body");
    expect(solarExplorerSnapshot().selected).toBe("mercury");
    press("Previous body");
    press("Previous body");
    expect(solarExplorerSnapshot().selected).toBeNull();
    press("Previous body");
    expect(solarExplorerSnapshot().selected).toBe("pluto");
    press("Zoom in");
    press("Zoom out");
    press("Rotate left");
    press("Rotate right");
    expect(solarExplorerSnapshot().rotation).toBeCloseTo(0);
    const select = document.querySelector<HTMLSelectElement>("select");
    act(() => {
      if (select) {
        select.value = "earth";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(solarExplorerSnapshot().selected).toBe("earth");
    const revision = solarExplorerSnapshot().resetRevision;
    act(() =>
      [...document.querySelectorAll<HTMLButtonElement>("button")]
        .find((button) => button.textContent === "Reset view")
        ?.click(),
    );
    expect(solarExplorerSnapshot().resetRevision).toBe(revision + 1);
    expect(solarExplorerSnapshot().selected).toBeNull();
    view.unmount();
  });
});
