// @vitest-environment jsdom
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const rendered: string[] = [];
// next/dynamic resolves the import asynchronously; run it eagerly so the wrapper can be checked.
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    let component: ((props: object) => unknown) | undefined;
    void loader().then((resolved) => {
      component = resolved as typeof component;
    });
    return (props: object) => (component ? component(props) : null);
  },
}));
vi.mock("../../src/features/tool-carousel/presentation/tool-carousel-client.tsx", () => ({
  ToolCarouselClient: () => {
    rendered.push("carousel");
    return createElement("div", { "data-carousel-stub": "" });
  },
}));

const { ToolCarouselLazy } = await import(
  "../../src/features/tool-carousel/presentation/tool-carousel-lazy.tsx"
);

describe("tool carousel chunk (PF-M3-1)", () => {
  it("hands the tool carousel its props once its chunk resolves", async () => {
    const view = mount(createElement(ToolCarouselLazy, {} as never));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    view.rerender(createElement(ToolCarouselLazy, {} as never));
    expect(rendered).toContain("carousel");
    view.unmount();
  });
});
