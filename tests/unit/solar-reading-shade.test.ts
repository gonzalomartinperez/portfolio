// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { createReadingShade } from "../../src/features/solar-system/adapters/solar-system-reading.ts";

/** Only layout measurement is exercised: a recording stand-in replaces the WebGL renderer. */
const renderer = () =>
  ({
    getDrawingBufferSize: (target: { set(x: number, y: number): void }) => target.set(800, 600),
    getRenderTarget: () => null,
    getClearAlpha: () => 1,
    setRenderTarget: vi.fn(),
    setClearAlpha: vi.fn(),
    clear: vi.fn(),
    render: vi.fn(),
  }) as never;

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
  x: left,
  y: top,
  toJSON: () => ({}),
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("reading shade measurement", () => {
  test("covers prose, link and button labels once, without double-counting nested text", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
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
    document.body.innerHTML = `<main>
      <p>Prose</p>
      <a href="/work">Pill label</a>
      <button type="button">Action</button>
      <ul><li>Item <a href="/x">nested link</a></li></ul>
      <div aria-hidden="true"><a href="/hidden">Hidden</a></div>
    </main>`;
    Range.prototype.getBoundingClientRect = () => box(10, 10, 120, 24) as DOMRect;
    const shade = createReadingShade();
    shade.render(renderer(), 800, 600, true);
    // p, a, button and the li (its nested link is covered by the item): four blocks.
    expect(shade.count).toBe(4);
    shade.dispose();
  });
});
