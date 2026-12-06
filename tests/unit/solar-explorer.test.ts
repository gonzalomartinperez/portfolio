// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SolarExplorer } from "../../src/features/solar-system/presentation/solar-explorer.tsx";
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
});
