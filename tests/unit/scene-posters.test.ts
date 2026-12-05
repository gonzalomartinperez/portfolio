import { describe, expect, test, vi } from "vitest";
import {
  hidePage,
  type PosterBrowser,
  type PosterPage,
  posterFileName,
  posterTargets,
  posterThemes,
  renderPosters,
  spoofHardwareGpu,
} from "../../tools/scene-posters.ts";

function fakeBrowser() {
  const log: string[] = [];
  const contexts: Record<string, unknown>[] = [];
  const initThemes: string[] = [];
  const page: PosterPage = {
    goto: async (url) => void log.push(`goto ${url}`),
    waitForSelector: async (selector) => void log.push(`wait ${selector}`),
    evaluate: async () => void log.push("evaluate"),
    addStyleTag: async () => void log.push("style"),
    screenshot: async () => Buffer.from("png"),
  };
  const browser: PosterBrowser = {
    newContext: async (options) => {
      contexts.push(options);
      return {
        addInitScript: async (_script, theme) => void initThemes.push(theme),
        newPage: async () => page,
        close: async () => void log.push("close"),
      };
    },
    close: async () => {},
  };
  return { browser, log, contexts, initThemes };
}

describe("renderPosters", () => {
  test("captures one poster per theme and orientation at the fixed solar time", async () => {
    const fake = fakeBrowser();
    const encode = vi.fn(async () => ({ width: 10, height: 20, size: 30 }));
    const lines: string[] = [];
    const files = await renderPosters({
      browser: fake.browser,
      origin: "https://127.0.0.1:3000",
      output: "/out",
      encode,
      log: (line) => lines.push(line),
    });
    expect(files).toEqual(
      posterThemes.flatMap((theme) =>
        posterTargets.map((target) => `/out/${posterFileName(theme, target.name)}`),
      ),
    );
    expect(files).toHaveLength(4);
    expect(encode).toHaveBeenCalledTimes(4);
    expect(fake.initThemes).toEqual(["dark", "dark", "light", "light"]);
    expect(fake.contexts[1]).toMatchObject({ deviceScaleFactor: 2, viewport: { width: 390 } });
    expect(fake.log.filter((line) => line.startsWith("goto"))).toEqual(
      Array(4).fill("goto /stack?solarDebug=1&solarTime=0"),
    );
    expect(fake.log.filter((line) => line === "close")).toHaveLength(4);
    expect(lines[0]).toContain("10x20 30 B");
  });
});

describe("in-page helpers", () => {
  test("posters are named by theme and orientation", () => {
    expect(posterFileName("light", "mobile")).toBe("scene-poster-light-mobile.avif");
  });

  test("hidePage reports the document as hidden and announces it", () => {
    const events: string[] = [];
    const document = {
      addEventListener: (name: string) => events.push(name),
      dispatchEvent: (event: { type: string }) => events.push(event.type),
    };
    vi.stubGlobal("document", document);
    vi.stubGlobal(
      "Event",
      class {
        constructor(public type: string) {}
      },
    );
    hidePage();
    expect((document as unknown as { hidden: boolean }).hidden).toBe(true);
    expect(events).toContain("visibilitychange");
    vi.unstubAllGlobals();
  });

  test("spoofHardwareGpu stores the theme and renames the GPU only for the unmasked renderer", () => {
    const store = new Map<string, string>();
    class Context {
      getParameter(name: number) {
        return `native-${name}`;
      }
    }
    vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => store.set(k, v) });
    vi.stubGlobal("WebGLRenderingContext", Context);
    vi.stubGlobal("WebGL2RenderingContext", class extends Context {});
    spoofHardwareGpu("dark");
    expect(store.get("theme")).toBe("dark");
    const context = new (
      globalThis as never as { WebGLRenderingContext: typeof Context }
    ).WebGLRenderingContext();
    expect(context.getParameter(0x9246)).toBe("Poster GPU");
    expect(context.getParameter(1)).toBe("native-1");
    vi.unstubAllGlobals();
  });
});
