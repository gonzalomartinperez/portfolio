// @vitest-environment jsdom
import { createElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const state = { pathname: "/", paused: false, ready: (_value: boolean) => {} };
const stillProps: { stillOnCompact?: boolean }[] = [];

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("../../src/shared/motion/motion-state.ts", () => ({
  usePageMotionPaused: () => state.paused,
}));
vi.mock("../../src/features/solar-system/presentation/solar-system.tsx", () => ({
  SolarSystem: (props: { onReadyChange: (value: boolean) => void; stillOnCompact: boolean }) => {
    state.ready = props.onReadyChange;
    stillProps.push({ stillOnCompact: props.stillOnCompact });
    return createElement("div", { "data-solar-stub": "" });
  },
}));

const { AmbientField } = await import(
  "../../src/features/solar-system/presentation/ambient-field.tsx"
);
const versions = {} as never;
const field = (container: HTMLElement) =>
  container.querySelector("[data-ambient-field]") as HTMLElement;

beforeEach(() => {
  state.pathname = "/";
  state.paused = false;
  stillProps.length = 0;
});

describe("AmbientField", () => {
  test("a reading route shows the poster: static, no scene mounted", () => {
    state.pathname = "/cv";
    const view = mount(createElement(AmbientField, { textureVersions: versions }));
    expect(field(view.container).dataset.sceneMode).toBe("poster");
    expect(field(view.container).dataset.state).toBe("static");
    expect(view.container.querySelector("[data-solar-stub]")).toBeNull();
    view.unmount();
  });

  test("a live route mounts the scene: static until ready, then running or paused", () => {
    const view = mount(createElement(AmbientField, { textureVersions: versions }));
    expect(field(view.container).dataset.sceneMode).toBe("live");
    expect(field(view.container).dataset.state).toBe("static");
    act(() => state.ready(true));
    expect(field(view.container).dataset.state).toBe("running");
    state.paused = true;
    view.rerender(createElement(AmbientField, { textureVersions: versions }));
    expect(field(view.container).dataset.state).toBe("paused");
    view.unmount();
  });

  test("only Home hands the motion to the hero, so other live routes animate the field", () => {
    const home = mount(createElement(AmbientField, { textureVersions: versions }));
    expect(stillProps.at(-1)?.stillOnCompact).toBe(true);
    home.unmount();
    state.pathname = "/es/stack";
    const stack = mount(createElement(AmbientField, { textureVersions: versions }));
    expect(stillProps.at(-1)?.stillOnCompact).toBe(false);
    stack.unmount();
  });

  test("leaving a live route for a reading route releases the scene", () => {
    const view = mount(createElement(AmbientField, { textureVersions: versions }));
    expect(view.container.querySelector("[data-solar-stub]")).not.toBeNull();
    state.pathname = "/contact";
    view.rerender(createElement(AmbientField, { textureVersions: versions }));
    expect(view.container.querySelector("[data-solar-stub]")).toBeNull();
    expect(field(view.container).dataset.sceneMode).toBe("poster");
    view.unmount();
  });
});
