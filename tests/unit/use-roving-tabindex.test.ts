// @vitest-environment jsdom
import { createElement } from "react";
import { describe, expect, test } from "vitest";
import { syncRovingTabindex, useRovingTabindex } from "../../src/shell/use-roving-tabindex.ts";
import { act, mount } from "../helpers/dom.ts";

function Group({ route, disabled = false }: { route: string; disabled?: boolean }) {
  const roving = useRovingTabindex<HTMLDivElement>(route);
  return createElement(
    "div",
    { ...roving, "data-testid": "group" },
    createElement("a", { href: "/a", id: "a" }, "A"),
    createElement(
      "a",
      { href: "/b", id: "b", "aria-current": route === "/b" ? "page" : undefined },
      "B",
    ),
    createElement("button", { id: "c", disabled, type: "button" }, "C"),
    createElement("a", { href: "/d", id: "d" }, "D"),
  );
}

const tabindexes = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("a, button")).map((item) => item.getAttribute("tabindex"));

const press = (target: Element, key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
};

describe("useRovingTabindex", () => {
  test("leaves one tab stop, preferring the current page", () => {
    const view = mount(createElement(Group, { route: "/b" }));
    expect(tabindexes(view.container)).toEqual(["-1", "0", "-1", "-1"]);
    view.unmount();
  });

  test("falls back to the first control and skips disabled ones", () => {
    const view = mount(createElement(Group, { route: "/", disabled: true }));
    expect(tabindexes(view.container)).toEqual(["0", "-1", null, "-1"]);
    view.unmount();
  });

  test("arrows, Home and End move focus and the tab stop", () => {
    const view = mount(createElement(Group, { route: "/" }));
    const get = (id: string) => view.container.querySelector(`#${id}`) as HTMLElement;
    act(() => get("a").focus());
    expect(press(get("a"), "ArrowRight").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get("b"));
    press(get("b"), "ArrowRight");
    expect(document.activeElement).toBe(get("c"));
    press(get("c"), "End");
    expect(document.activeElement).toBe(get("d"));
    expect(tabindexes(view.container)).toEqual(["-1", "-1", "-1", "0"]);
    expect(press(get("d"), "ArrowRight").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(get("d"));
    press(get("d"), "Home");
    expect(document.activeElement).toBe(get("a"));
    view.unmount();
  });

  test("ignores other keys, modified keys and unknown targets", () => {
    const view = mount(createElement(Group, { route: "/" }));
    const a = view.container.querySelector("#a") as HTMLElement;
    act(() => a.focus());
    expect(press(a, "Enter").defaultPrevented).toBe(false);
    expect(press(a, "ArrowRight", { shiftKey: true }).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(a);
    const group = view.container.firstElementChild as HTMLElement;
    expect(press(group, "ArrowRight").defaultPrevented).toBe(false);
    view.unmount();
  });

  test("follows a control that becomes enabled and a route change", () => {
    const view = mount(createElement(Group, { route: "/", disabled: true }));
    view.rerender(createElement(Group, { route: "/b" }));
    expect(tabindexes(view.container)).toEqual(["-1", "0", "-1", "-1"]);
    view.unmount();
  });

  test("syncRovingTabindex keeps the focused control as the tab stop", () => {
    const view = mount(createElement(Group, { route: "/b" }));
    const d = view.container.querySelector("#d") as HTMLElement;
    act(() => d.focus());
    syncRovingTabindex(view.container.firstElementChild as HTMLElement);
    expect(tabindexes(view.container)).toEqual(["-1", "-1", "-1", "0"]);
    view.unmount();
  });
});
