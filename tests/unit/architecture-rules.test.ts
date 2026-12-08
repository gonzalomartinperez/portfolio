import { describe, expect, test } from "vitest";
import {
  appImportViolation,
  clientReachViolation,
  clientSizeExceptions,
  isRendererModule,
  presentationAdapterViolation,
  sceneMotionViolation,
  sourceRuleViolations,
  stripComments,
} from "../../tools/architecture-policy.ts";

const g1 =
  "presentation cannot statically import adapters (G1); load them with import() or import types";
const g3 =
  "src/app may import only views, shell, shared, config, content and registered feature entries (G3)";
const presentation = "src/features/hero/presentation/hero-stage.tsx";
const adapter = "src/features/hero/adapters/scene-runtime.ts";
const staticLink = { runtime: true, dynamic: false };

describe("G1 presentation to adapters", () => {
  test("only a static runtime link from presentation to an adapter fails", () => {
    expect(presentationAdapterViolation(presentation, adapter, staticLink)).toBe(g1);
    expect(
      presentationAdapterViolation(presentation, adapter, { runtime: true, dynamic: true }),
    ).toBe(null);
    expect(
      presentationAdapterViolation(presentation, adapter, { runtime: false, dynamic: false }),
    ).toBe(null);
    expect(presentationAdapterViolation(presentation, undefined, staticLink)).toBe(null);
    expect(presentationAdapterViolation("src/features/hero/domain/a.ts", adapter, staticLink)).toBe(
      null,
    );
    expect(
      presentationAdapterViolation(presentation, "src/features/hero/domain/a.ts", staticLink),
    ).toBe(null);
    expect(presentationAdapterViolation("src/views/a.tsx", adapter, staticLink)).toBe(null);
    expect(presentationAdapterViolation(presentation, "src/shared/ui/a.ts", staticLink)).toBe(null);
  });
});

describe("G3 src/app imports", () => {
  test("allows composition layers and registered feature entries", () => {
    for (const to of [
      "src/app/a.ts",
      "src/views/a.tsx",
      "src/shell/a.tsx",
      "src/shared/ui/a.tsx",
      "config/site.ts",
      "content/index.ts",
      "src/features/analytics/entry.tsx",
    ])
      expect(appImportViolation("src/app/page.tsx", to), to).toBe(null);
  });
  test("rejects everything else, and only for src/app sources", () => {
    for (const to of [
      "public/data.json",
      "media/identity/avatar.png",
      "contracts/assistant-api/types.d.ts",
      "tools/a.ts",
      "src/features/hero/adapters/scene-runtime.ts",
      "src/appendix/a.ts",
      "configs/a.ts",
    ])
      expect(appImportViolation("src/app/page.tsx", to), to).toBe(g3);
    expect(appImportViolation("src/views/a.tsx", "public/data.json")).toBe(null);
    expect(appImportViolation("src/application/a.ts", "public/data.json")).toBe(null);
    expect(appImportViolation("src/app/page.tsx", undefined)).toBe(null);
  });
});

describe("G5 and G6 client reach", () => {
  test("forbidden data, the server env module and the size budget", () => {
    expect(clientReachViolation("content/technologies.ts", 1)).toBe(
      "client modules cannot reach content/technologies.ts (G5)",
    );
    expect(clientReachViolation("content/cv-public.json", 1)).toBe(
      "client modules cannot reach content/cv-public.json (G5)",
    );
    expect(clientReachViolation("config/env.server.ts", 1)).toBe(
      "client modules cannot reach config/env.server.ts (G6)",
    );
    expect(clientReachViolation(undefined, 10 ** 9)).toBe(null);
    expect(clientReachViolation("config/env.public.ts", 100)).toBe(null);
    expect(clientReachViolation("src/a.ts", 20480)).toBe(null);
    expect(clientReachViolation("src/a.ts", 20481)).toBe(
      "client modules cannot reach src/a.ts, over its size budget (G5)",
    );
  });
  test("every size exception is a ratchet above the plain budget", () => {
    for (const [path, max] of clientSizeExceptions) {
      expect(max).toBeGreaterThan(20480);
      expect(clientReachViolation(path, max)).toBe(null);
      expect(clientReachViolation(path, max + 1)).toBe(
        `client modules cannot reach ${path}, over its size budget (G5)`,
      );
    }
  });
});

describe("G9 renderer modules", () => {
  test("shared scene, gpu adapters and registered adapters are renderer modules", () => {
    expect(isRendererModule("src/shared/scene/scene-host.ts")).toBe(true);
    expect(isRendererModule("src/features/hero/adapters/gpu/a.ts")).toBe(true);
    expect(isRendererModule("src/features/hero/adapters/field-engine.ts")).toBe(true);
    expect(isRendererModule("src/features/hero/adapters/other.ts")).toBe(false);
    expect(isRendererModule("src/features/hero/presentation/gpu/a.ts")).toBe(false);
    expect(isRendererModule("src/shared/sceneX/a.ts")).toBe(false);
    expect(isRendererModule("src/shared/ui/a.ts")).toBe(false);
  });
});

describe("G12 pause hook", () => {
  const motion = "src/shared/motion/motion-state.ts";
  const link = (target: string | undefined, imported: string, local = imported) => ({
    target,
    names: [{ imported, local }],
  });
  const message =
    "scene components must import and call usePageMotionPaused from the shared motion state (G12)";
  test("requires an import from motion-state and a call of the local name", () => {
    const hook = "usePageMotionPaused";
    expect(sceneMotionViolation([link(motion, hook)], new Set([hook]))).toBe(null);
    expect(sceneMotionViolation([link(motion, hook, "paused")], new Set(["paused"]))).toBe(null);
    expect(sceneMotionViolation([link(motion, hook, "paused")], new Set([hook]))).toBe(message);
    expect(sceneMotionViolation([link(motion, hook)], new Set())).toBe(message);
    expect(sceneMotionViolation([link("src/shared/motion/other.ts", hook)], new Set([hook]))).toBe(
      message,
    );
    expect(sceneMotionViolation([link(undefined, hook)], new Set([hook]))).toBe(message);
    expect(sceneMotionViolation([link(motion, "setPageMotionPaused")], new Set([hook]))).toBe(
      message,
    );
    expect(sceneMotionViolation([], new Set([hook]))).toBe(message);
  });
});

describe("stripComments", () => {
  test.each([
    ["a // x", "a     "],
    ["a // x\nb", "a     \nb"],
    ["a /* x\ny */ b", "a     \n     b"],
    ["a /* unterminated", `a${" ".repeat(16)}`],
    ['"// no" // yes', '"// no"       '],
    ["'/* no */' x", "'/* no */' x"],
    ["`// no` x", "`// no` x"],
    ['"a\\"// still" // c', '"a\\"// still"     '],
    ["a / b", "a / b"],
  ])("%j", (input, output) => {
    expect(stripComments(input)).toBe(output);
    expect(stripComments(input)).toHaveLength(input.length);
  });
});

describe("text rules", () => {
  const rules = sourceRuleViolations;
  const env = "process.env is read only in config/env.server.ts and config/env.public.ts (G6)";
  const gpu = "GPU contexts are created only in registered scene adapters (G9)";
  const gsap = "gsap is forbidden (G11)";

  test("ignore unrelated files", () => {
    expect(rules("src/a.json", "process.env")).toEqual([]);
    expect(rules("src/a.md", "process.env")).toEqual([]);
    expect(rules("tools/a.ts", "process.env.X; new WebGLRenderer(); import 'gsap'")).toEqual([]);
    expect(rules("config/a.css", "a { transition: all; }")).toEqual([]);
  });

  test("G6 reports the first read with its line, in src, config and content", () => {
    for (const file of ["src/shared/ui/a.ts", "config/a.ts", "content/a.ts", "src/app/a.tsx"])
      expect(rules(file, "\n\nexport const a = process.env.X;")).toEqual([`3: ${env}`]);
    for (const code of [
      'process["env"].X',
      "process['env'].X",
      "process[`env`].X",
      "process . env.X",
      "process?.env.X",
      "const { a, env } = process;",
      "const {env}=process",
    ])
      expect(rules("src/shared/ui/a.ts", code), code).toEqual([`1: ${env}`]);
    for (const code of ["process.envelope", "const { env } = other;", "const processor = 1;"])
      expect(rules("src/shared/ui/a.ts", code), code).toEqual([]);
    expect(rules("src/shared/ui/a.ts", "// process.env\n/* process.env */")).toEqual([]);
    expect(rules("config/env.server.ts", 'import "server-only";\nprocess.env.A')).toEqual([]);
  });

  test("G6 env.server needs server-only and env.public needs NEXT_PUBLIC_ names", () => {
    const missing = '1: config/env.server.ts must start with import "server-only" (G6)';
    expect(rules("config/env.server.ts", "export const a = 1;")).toEqual([missing]);
    expect(rules("config/env.server.ts", '// import "server-only"\nexport const a = 1;')).toEqual([
      missing,
    ]);
    expect(rules("config/env.server.ts", "\n  import 'server-only';")).toEqual([]);
    expect(
      rules("config/env.public.ts", "x\nprocess.env.NEXT_PUBLIC_A;\nprocess.env.SECRET;"),
    ).toEqual(["3: config/env.public.ts reads only NEXT_PUBLIC_ names (G6)"]);
    expect(rules("config/env.public.ts", "process.env.NEXT_PUBLIC_A")).toEqual([]);
  });

  test("G9 flags renderer construction outside renderer modules", () => {
    for (const code of [
      "new WebGLRenderer()",
      "new THREE.WebGLRenderer()",
      "new a.b.OffscreenCanvas(1, 1)",
      'c.getContext("webgl")',
      "c.getContext( 'webgl2' )",
      "c.getContext(`experimental-webgl`)",
      "c.transferControlToOffscreen()",
    ])
      expect(rules("src/shared/ui/a.ts", `\n${code}`), code).toEqual([`2: ${gpu}`]);
    for (const code of [
      "let r: WebGLRenderer;",
      "let c: OffscreenCanvas;",
      'c.getContext("2d")',
      "new WebGLRendererX()",
      "// new WebGLRenderer()",
    ])
      expect(rules("src/shared/ui/a.ts", code), code).toEqual([]);
    expect(rules("src/shared/scene/a.ts", "new WebGLRenderer()")).toEqual([]);
    expect(rules("src/features/hero/adapters/gpu/a.ts", "new WebGLRenderer()")).toEqual([]);
    expect(rules("content/a.ts", "new WebGLRenderer()")).toEqual([]);
  });

  test("G11 bans every gsap import form", () => {
    for (const code of [
      'import { gsap } from "gsap";',
      "import x from 'gsap/ScrollTrigger';",
      'export * from"gsap";',
      'const m = import("gsap");',
      'const m = import ( "gsap/all" );',
      'const m = require("gsap");',
    ])
      expect(rules("src/shared/ui/a.ts", `\n${code}`), code).toEqual([`2: ${gsap}`]);
    for (const code of [
      'import x from "gsapx";',
      'import x from "my-gsap";',
      'const gsap = "gsap";',
      '// import "gsap"',
    ])
      expect(rules("src/shared/ui/a.ts", code), code).toEqual([]);
  });

  test("the shared pause state must honour prefers-reduced-motion", () => {
    const file = "src/shared/motion/motion-storage.ts";
    const message = "1: the shared motion pause state must honour prefers-reduced-motion (G12)";
    expect(rules(file, "export const a = 1;")).toEqual([message]);
    expect(rules(file, "// prefers-reduced-motion")).toEqual([message]);
    expect(rules(file, 'export const q = "(prefers-reduced-motion: reduce)";')).toEqual([]);
  });

  test("G11 CSS: transition all and layout properties with their lines", () => {
    const css = (source: string) => rules("src/views/a.module.css", source);
    expect(css(".a {\n transition: all 1s;\n}")).toEqual(["2: transition: all is forbidden (G11)"]);
    expect(css(".a { transition-property: all; }")).toEqual([
      "1: transition: all is forbidden (G11)",
    ]);
    for (const property of ["width", "height", "top", "left", "margin", "margin-top"])
      expect(css(`.a { transition: opacity 1s, ${property} 1s; }`), property).toEqual([
        "1: transitions of layout properties are forbidden (G11)",
      ]);
    for (const ok of [
      "transition: opacity 1s, transform 1s",
      "transition-property: min-width, max-height, border-left-color",
      "transition: all-day 1s",
      "my-transition: all",
      "/* transition: all */",
      "transition: color 1s; width: 1px",
    ])
      expect(css(`.a { ${ok}; }`), ok).toEqual([]);
  });

  test("G11 CSS: keyframes animating layout properties, including nested braces", () => {
    const css = (source: string) => rules("src/views/a.module.css", source);
    const message = (line: number) =>
      `${line}: keyframes animating layout properties are forbidden (G11)`;
    expect(css("\n@keyframes grow { from { height: 0; } to { height: 1px; } }")).toEqual([
      message(2),
    ]);
    expect(css("@keyframes m { 50% { margin-left : 1px; } }")).toEqual([message(1)]);
    expect(css("@media (a) { @keyframes g { to { width: 1px; } } }")).toEqual([message(1)]);
    expect(
      css("@keyframes f { from { opacity: 0; } to { opacity: 1; } } .a { width: 1px; }"),
    ).toEqual([]);
    expect(css("@keyframes f { to { min-width: 1px; border-top: 0; } }")).toEqual([]);
    expect(css("@keyframes f { /* width: 1px; */ to { opacity: 1; } }")).toEqual([]);
    expect(css("@keyframes f { to { opacity: 1; }")).toEqual([]);
  });
});
