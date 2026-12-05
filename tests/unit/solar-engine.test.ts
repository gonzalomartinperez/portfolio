// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// The engine owns a WebGL context, which jsdom lacks. Everything it talks to is replaced by a
// permissive fake so its scheduling (30 fps cap, idle stop, on-demand, pause, wake) can be driven.
const fakes = vi.hoisted(() => {
  const any = (overrides: Record<PropertyKey, unknown> = {}): unknown =>
    new Proxy(function fake() {}, {
      get: (_t, key) => {
        if (key in overrides) return overrides[key];
        if (key === "then") return undefined;
        if (key === Symbol.toPrimitive) return () => 0;
        return any();
      },
      set: () => true,
      apply: () => any(),
      construct: () => any() as object,
    });
  const counters = { renders: 0, rendersAtStop: 0 };
  const renderer = any({
    getContext: () => ({ getExtension: () => null, getError: () => 0 }),
    getContextAttributes: () => ({ antialias: false }),
    compileAsync: async () => "compiled",
    render: () => {
      counters.renders++;
    },
    info: { memory: { textures: 0 }, render: { calls: 0 } },
  });
  return { any, counters, renderer };
});

vi.mock("three", () => ({
  ACESFilmicToneMapping: 4,
  SRGBColorSpace: "srgb",
  WebGLRenderer: function WebGLRenderer() {
    return fakes.renderer;
  },
  Group: function Group() {
    return fakes.any();
  },
  PerspectiveCamera: function PerspectiveCamera() {
    return fakes.any({ aspect: 1, fov: 40, position: fakes.any() });
  },
  Scene: function Scene() {
    return fakes.any();
  },
  Vector3: function Vector3() {
    return fakes.any();
  },
  Texture: function Texture() {},
}));
vi.mock("three/addons/controls/OrbitControls.js", () => ({
  OrbitControls: function OrbitControls() {
    return fakes.any();
  },
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-textures.ts", () => ({
  sourceWidth: () => 0,
  createSolarTextures: () =>
    fakes.any({
      load: async () => {},
      refit: async (callback?: () => void) => {
        callback?.();
      },
      values: () => [],
      bytes: () => 0,
      size: 0,
    }),
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-bodies.ts", () => ({
  createSolarBodies: () => fakes.any({ bodies: [] }),
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-sky.ts", () => ({
  createSolarSky: () => fakes.any({ bytes: 0 }),
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-reading.ts", () => ({
  createReadingShade: () => fakes.any({ uniforms: { readingBoost: { value: 0 } }, count: 0 }),
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-resources.ts", () => ({
  createResourceTracker: () => fakes.any(),
  createSharedUniforms: () => ({ pixelRatio: { value: 1 }, lightMode: { value: 0 } }),
}));
vi.mock("../../src/features/solar-system/adapters/solar-system-quality.ts", () => ({
  qualitySteps: [1, 0.8],
  createQualityController: () => ({
    refreshMs: 1000 / 60,
    scale: 1,
    level: 0,
    calibrate() {},
    discard() {},
    sample() {},
    dispose() {},
  }),
}));

const { createSolarSystemEngine } = await import(
  "../../src/features/solar-system/adapters/solar-system-engine.ts"
);

let frames: Map<number, FrameRequestCallback>;
let nextFrame = 1;
let clock = 0;

const runFrames = (count: number, step = 1000 / 60) => {
  for (let i = 0; i < count; i++) {
    clock += step;
    const pending = [...frames.entries()];
    frames.clear();
    for (const [, callback] of pending) callback(clock);
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  frames = new Map();
  nextFrame = 1;
  clock = 1000;
  fakes.counters.renders = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function start(options: Partial<Parameters<typeof createSolarSystemEngine>[1]> = {}) {
  const host = document.createElement("div");
  const canvas = document.createElement("canvas") as HTMLCanvasElement & {
    getSolarDebugSnapshot?: unknown;
  };
  host.appendChild(canvas);
  document.body.appendChild(host);
  canvas.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
  const onReady = vi.fn();
  const onUnavailable = vi.fn();
  const engine = createSolarSystemEngine(canvas as never, {
    paused: false,
    light: false,
    fixedTime: null,
    debug: false,
    onDemand: false,
    textureVersions: {} as never,
    onReady,
    onUnavailable,
    ...options,
  });
  await vi.advanceTimersByTimeAsync(0);
  return { engine, canvas, onReady, onUnavailable };
}

describe("solar engine frame loop", () => {
  test("becomes ready and animates at the capped reading rate", async () => {
    const { engine, onReady } = await start();
    expect(onReady).toHaveBeenCalledTimes(1);
    fakes.counters.renders = 0;
    runFrames(60);
    // 60 display frames at 60 Hz draw about half of them behind content.
    expect(fakes.counters.renders).toBeGreaterThan(25);
    expect(fakes.counters.renders).toBeLessThan(35);
    engine.dispose();
  });

  test("stops animating after ten idle seconds and resumes on visitor input", async () => {
    const { engine } = await start();
    runFrames(4);
    vi.advanceTimersByTime(10_000);
    expect(frames.size).toBe(0);
    fakes.counters.renders = 0;
    runFrames(10);
    expect(fakes.counters.renders).toBe(0);
    window.dispatchEvent(new Event("pointermove"));
    expect(frames.size).toBe(1);
    runFrames(10);
    expect(fakes.counters.renders).toBeGreaterThan(0);
    engine.dispose();
  });

  test("input while running restarts the idle countdown", async () => {
    const { engine } = await start();
    vi.advanceTimersByTime(9_000);
    window.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(9_000);
    expect(frames.size).toBe(1);
    vi.advanceTimersByTime(1_000);
    expect(frames.size).toBe(0);
    engine.dispose();
  });

  test("pausing stops the loop and resuming restarts it", async () => {
    const { engine } = await start();
    engine.setPaused(true);
    expect(frames.size).toBe(0);
    engine.setPaused(false);
    expect(frames.size).toBe(1);
    engine.dispose();
  });

  test("on-demand mode draws once, never loops, and redraws on scroll", async () => {
    const { engine } = await start({ onDemand: true });
    expect(frames.size).toBe(0);
    fakes.counters.renders = 0;
    window.dispatchEvent(new Event("scroll"));
    expect(fakes.counters.renders).toBe(1);
    engine.setOnDemand(false);
    expect(frames.size).toBe(1);
    engine.setOnDemand(true);
    expect(frames.size).toBe(0);
    engine.setOnDemand(true);
    engine.dispose();
  });

  test("a fixed clock never goes idle", async () => {
    const { engine } = await start({ fixedTime: 0 });
    vi.advanceTimersByTime(60_000);
    expect(frames.size).toBe(1);
    engine.dispose();
  });

  test("dispose stops the loop and removes the wake listeners", async () => {
    const { engine } = await start();
    engine.dispose();
    expect(frames.size).toBe(0);
    window.dispatchEvent(new Event("pointermove"));
    expect(frames.size).toBe(0);
    engine.dispose();
  });

  test("a failed texture load reports the scene unavailable", async () => {
    const textures = await import(
      "../../src/features/solar-system/adapters/solar-system-textures.ts"
    );
    vi.spyOn(textures, "createSolarTextures").mockReturnValueOnce(
      fakes.any({
        load: async () => {
          throw new Error("texture");
        },
        bytes: () => 0,
      }) as never,
    );
    const { engine, onUnavailable } = await start();
    expect(onUnavailable).toHaveBeenCalledWith("texture");
    engine.dispose();
  });
});

describe("solar engine controls", () => {
  test("changing the theme or immersion redraws a stopped scene", async () => {
    const { engine } = await start({ paused: true });
    fakes.counters.renders = 0;
    engine.setLight(true);
    expect(fakes.counters.renders).toBeGreaterThan(0);
    engine.setImmersive(true);
    engine.setImmersive(false);
    engine.dispose();
  });

  test("moves the canvas to a new host and back to its original", async () => {
    const { engine, canvas } = await start();
    const original = canvas.parentElement;
    const host = document.createElement("div");
    document.body.appendChild(host);
    engine.setHost(host);
    expect(canvas.parentElement).toBe(host);
    engine.setHost(host);
    engine.setHost(null);
    expect(canvas.parentElement).toBe(original);
    engine.dispose();
  });

  test("a lost context stops the loop and reports the scene unavailable", async () => {
    const { engine, canvas, onUnavailable } = await start();
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(onUnavailable).toHaveBeenCalledWith("context");
    expect(frames.size).toBe(0);
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(frames.size).toBe(1);
    engine.dispose();
  });

  test("exposes a debug snapshot only when asked", async () => {
    const quiet = await start();
    expect(quiet.canvas.getSolarDebugSnapshot).toBeUndefined();
    quiet.engine.dispose();
    const debug = await start({ debug: true });
    const snapshot = (debug.canvas.getSolarDebugSnapshot as () => { paused: boolean })();
    expect(snapshot.paused).toBe(false);
    debug.engine.dispose();
  });
});
