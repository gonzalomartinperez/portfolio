// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const state = vi.hoisted(() => ({
  pathname: "/",
  presentation: undefined as
    | undefined
    | {
        preferences: { locale: string; theme: string };
        context?: { opened_path: string; current_path: string; presentation: string };
        visible: boolean;
        focus: number;
        onMenuChange: (open: boolean) => void;
      },
  released: 0,
  held: 0,
}));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("next/dynamic", () => ({
  // The lazy assistant becomes a probe that records the props the surface hands it.
  default: () => (props: { presentation: NonNullable<typeof state.presentation> }) => {
    state.presentation = props.presentation;
    return createElement("input", { "data-testid": "assistant-input" });
  },
}));
vi.mock("../../src/shared/motion/motion-state.ts", () => ({
  holdPageMotion: () => {
    state.held += 1;
    return () => {
      state.released += 1;
    };
  },
}));

import { AssistantSurface } from "../../src/features/assistant/presentation/assistant-surface.tsx";

function stubViewport(mobile: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches: mobile,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
}

const section = (root: HTMLElement) => root.querySelector("#portfolio-assistant") as HTMLElement;
const launcher = (root: HTMLElement) =>
  root.querySelector("button[aria-controls]") as HTMLButtonElement;
const press = (target: Element, key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
  });

describe("AssistantSurface", () => {
  beforeEach(() => {
    state.pathname = "/";
    state.presentation = undefined;
    state.released = 0;
    state.held = 0;
    document.body.innerHTML = "";
    document.body.style.overflow = "";
    delete document.documentElement.dataset.theme;
    stubViewport(false);
  });
  afterEach(() => vi.unstubAllGlobals());

  test("shows only the launcher until the visitor opens the assistant", () => {
    const view = mount(createElement(AssistantSurface));
    expect(launcher(view.container).getAttribute("aria-label")).toBe("Ask AI");
    expect(launcher(view.container).getAttribute("aria-expanded")).toBe("false");
    expect(section(view.container)).toBeNull();

    act(() => launcher(view.container).click());
    const panel = section(view.container);
    expect(panel.hidden).toBe(false);
    expect(panel.getAttribute("role")).toBe("region");
    expect(panel.getAttribute("aria-label")).toBe("Gonzalo’s assistant");
    expect(state.presentation?.visible).toBe(true);
    expect(state.presentation?.context).toMatchObject({
      opened_path: "/",
      current_path: "/",
      presentation: "compact",
    });
    expect(state.presentation?.preferences).toEqual({ locale: "en", theme: "dark" });
    view.unmount();
  });

  test("minimize and Escape close the panel and return focus to the launcher", () => {
    const view = mount(createElement(AssistantSurface));
    act(() => launcher(view.container).click());
    const minimize = view.container.querySelector(
      'button[aria-label="Minimize assistant"]',
    ) as HTMLButtonElement;
    act(() => minimize.click());
    expect(section(view.container).hidden).toBe(true);
    expect(document.activeElement).toBe(launcher(view.container));

    act(() => launcher(view.container).click());
    press(section(view.container), "Escape");
    expect(section(view.container).hidden).toBe(true);
    view.unmount();
  });

  test("expands to a larger panel and restores it", () => {
    const view = mount(createElement(AssistantSurface));
    act(() => launcher(view.container).click());
    const expand = view.container.querySelector(
      'button[aria-label="Expand panel"]',
    ) as HTMLButtonElement;
    act(() => expand.click());
    expect(state.presentation?.context?.presentation).toBe("expanded");
    expect(section(view.container).getAttribute("role")).toBe("dialog");
    expect(document.body.style.overflow).toBe("hidden");
    expect(state.held).toBeGreaterThan(0);

    act(() =>
      (
        view.container.querySelector('button[aria-label="Restore panel"]') as HTMLButtonElement
      ).click(),
    );
    expect(state.presentation?.context?.presentation).toBe("compact");
    expect(document.body.style.overflow).toBe("");
    view.unmount();
  });

  test("uses Spanish labels under /es and follows the theme attribute", async () => {
    state.pathname = "/es/cv";
    const view = mount(createElement(AssistantSurface));
    expect(launcher(view.container).getAttribute("aria-label")).toBe("Preguntar a la IA");
    act(() => launcher(view.container).click());
    expect(section(view.container).getAttribute("aria-label")).toBe("Asistente de Gonzalo");
    expect(state.presentation?.preferences.locale).toBe("es");

    document.documentElement.dataset.theme = "light";
    await act(async () => {
      await Promise.resolve();
    });
    expect(state.presentation?.preferences.theme).toBe("light");
    view.unmount();
  });

  test("the assistant page has no launcher, keeps the footer inert and holds motion", () => {
    document.body.innerHTML = "<footer></footer>";
    state.pathname = "/assistant";
    const view = mount(createElement(AssistantSurface));
    document.body.append(view.container);
    expect(launcher(view.container)).toBeNull();
    expect(section(view.container).hidden).toBe(false);
    expect(state.presentation?.context?.presentation).toBe("page");
    expect(document.querySelector("body > footer")?.hasAttribute("inert")).toBe(true);
    expect(state.held).toBeGreaterThan(0);

    press(section(view.container), "Escape");
    expect(section(view.container).hidden).toBe(false);

    view.unmount();
    expect(document.querySelector("body > footer")?.hasAttribute("inert")).toBe(false);
    expect(state.released).toBeGreaterThan(0);
  });

  test("a mobile viewport opens a modal that hides the expand control and inerts the page", () => {
    stubViewport(true);
    const sibling = document.createElement("main");
    document.body.append(sibling);
    const view = mount(createElement(AssistantSurface));
    act(() => launcher(view.container).click());
    expect(view.container.querySelector('button[aria-label="Expand panel"]')).toBeNull();
    expect(section(view.container).getAttribute("aria-modal")).toBe("true");
    expect(sibling.hasAttribute("inert")).toBe(true);
    expect(state.presentation?.context?.presentation).toBe("expanded");

    act(() =>
      (
        view.container.querySelector('button[aria-label="Minimize assistant"]') as HTMLButtonElement
      ).click(),
    );
    expect(sibling.hasAttribute("inert")).toBe(false);
    view.unmount();
  });

  test("the history menu makes the surface modal and Tab stays inside it", () => {
    const rects = vi
      .spyOn(HTMLElement.prototype, "getClientRects")
      .mockReturnValue([{}] as unknown as DOMRectList);
    const view = mount(createElement(AssistantSurface));
    act(() => launcher(view.container).click());
    act(() => state.presentation?.onMenuChange(true));
    const panel = section(view.container);
    expect(panel.getAttribute("role")).toBe("dialog");

    const controls = Array.from(
      panel.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"),
    ).filter((element) => !element.closest("[inert]"));
    const first = controls[0] as HTMLElement;
    const last = controls.at(-1) as HTMLElement;

    // Focus outside the controls is pulled in, forwards and backwards.
    (document.body as HTMLElement).focus();
    press(panel, "Tab");
    expect(document.activeElement).toBe(first);
    (document.body as HTMLElement).focus();
    press(panel, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(last);

    // At the edges Tab wraps around.
    last.focus();
    press(panel, "Tab");
    expect(document.activeElement).toBe(first);
    first.focus();
    press(panel, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Other keys and Tab in the middle are left alone.
    press(panel, "a");
    expect(document.activeElement).toBe(last);
    act(() => state.presentation?.onMenuChange(false));
    rects.mockRestore();
    view.unmount();
  });
});
