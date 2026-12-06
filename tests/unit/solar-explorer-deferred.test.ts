// @vitest-environment jsdom
import { createElement } from "react";
import { describe, expect, test, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const gate = vi.hoisted(() => {
  let release: () => void = () => {};
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release: () => release() };
});

vi.mock("../../src/features/solar-system/presentation/solar-explorer-panel.tsx", async () => {
  await gate.ready;
  const { createElement: h } = await import("react");
  return {
    default: ({ open }: { open: boolean }) =>
      open ? h("div", { role: "dialog" }, "loaded panel") : null,
  };
});

describe("SolarExplorer first interaction", () => {
  test("a click before the chunk has loaded opens the dialog once it resolves", async () => {
    vi.stubGlobal("requestAnimationFrame", () => 1);
    window.scrollTo = vi.fn();
    const { SolarExplorer } = await import(
      "../../src/features/solar-system/presentation/solar-explorer.tsx"
    );
    const view = mount(createElement(SolarExplorer, { locale: "en" }));
    const trigger = view.container.querySelector<HTMLButtonElement>("[data-solar-explore]");
    act(() => trigger?.click());
    expect(document.querySelector("[role=dialog]")).toBeNull();
    await act(async () => {
      gate.release();
      await gate.ready;
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain("loaded panel"));
    view.unmount();
    vi.unstubAllGlobals();
  });
});
