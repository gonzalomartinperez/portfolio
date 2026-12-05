const featureLayers = new Map([
  ["analytics", new Set(["domain", "application", "adapters"])],
  ["architecture-diagrams", new Set(["domain", "presentation"])],
  ["assistant", new Set(["domain", "application", "adapters", "presentation"])],
  ["hero", new Set(["domain", "adapters", "presentation"])],
  ["project-gallery", new Set(["domain", "presentation"])],
  ["solar-system", new Set(["domain", "adapters", "presentation"])],
  ["technology-catalogue", new Set(["domain", "presentation"])],
  ["tool-carousel", new Set(["domain", "presentation"])],
]);
const featureFacades = new Set([
  "analytics/entry.tsx",
  "analytics/config.ts",
  "assistant/entry.tsx",
  "solar-system/texture-data.ts",
]);
const sharedCapabilities = new Set([
  "ui",
  "styles",
  "motion",
  "scene",
  "identity",
  "technology",
  "navigation",
  "contact",
  "editorial",
]);

export const publicEntries = new Set([
  "solar-system/texture-data.ts",
  "analytics/entry.tsx",
  "analytics/application/availability.ts",
  "analytics/config.ts",
  "solar-system/presentation/ambient-field.tsx",
  "solar-system/presentation/solar-explorer.tsx",
  "hero/presentation/hero-stage.tsx",
  "hero/presentation/static-constellation.tsx",
  "hero/presentation/tech-constellation.tsx",
  "architecture-diagrams/presentation/experience-architecture.tsx",
  "technology-catalogue/presentation/technology-catalogue.tsx",
  "tool-carousel/presentation/tool-carousel.tsx",
  "project-gallery/presentation/gallery-carousel.tsx",
  "assistant/presentation/assistant-host.tsx",
  "assistant/application/availability.ts",
]);

// These are owned module registries, not transitional placement exceptions.
export const contentPaths = new Set([
  "content/about-copy.ts",
  "content/academic-catalogue.ts",
  "content/chrome.ts",
  "content/cv-public.json",
  "content/en/about.ts",
  "content/en/education.ts",
  "content/en/experience.ts",
  "content/en/gallery.ts",
  "content/en/index.ts",
  "content/en/profile.ts",
  "content/en/projects.ts",
  "content/en/site.ts",
  "content/en/stack.ts",
  "content/es/about.ts",
  "content/es/education.ts",
  "content/es/experience.ts",
  "content/es/gallery.ts",
  "content/es/index.ts",
  "content/es/profile.ts",
  "content/es/projects.ts",
  "content/es/site.ts",
  "content/es/stack.ts",
  "content/experience-facts.ts",
  "content/filomena-gallery.ts",
  "content/filomena-image-dimensions.json",
  "content/pequeverso-gallery.ts",
  "content/pequeverso-image-dimensions.json",
  "content/index.ts",
  "content/privacy.ts",
  "content/public-documents.json",
  "content/site-copy.ts",
  "content/technologies.ts",
  "content/tool-carousel-copy.ts",
  "content/types.ts",
]);
export const configPaths = new Set([
  "config/env.ts",
  "config/locales.ts",
  "config/routes.ts",
  "config/site.ts",
  "config/cspell-words.txt",
  "config/solar-textures.ts",
]);
export const contractPaths = new Set([
  "contracts/assistant-api/openapi.json",
  "contracts/assistant-api/product-event.schema.json",
  "contracts/assistant-api/product-interaction-source.json",
  "contracts/assistant-api/product-interaction.examples.json",
  "contracts/assistant-api/product-interaction.schema.json",
  "contracts/assistant-api/source.json",
  "contracts/assistant-api/sse.examples.json",
  "contracts/assistant-api/sse.schema.json",
  "contracts/assistant-api/types.d.ts",
]);
export const mediaPaths = new Set([
  "media/companies/cooperativa-obrera.png",
  "media/companies/pequeverso.png",
  "media/companies/rampy.png",
  "media/companies/teamcubation.png",
  "media/identity/avatar.png",
  "media/identity/portrait-source.png",
  "media/identity/portrait.avif",
]);
export const isSharedPresentation = (file: string) =>
  /^src\/shared\/(?:ui|identity|technology|navigation|contact|editorial)\//.test(file);
export const isNeutralShared = (file: string) => /^src\/shared\/(?:ui|styles|motion)\//.test(file);

export function placementViolation(file: string): string | null {
  if (file.split("/").some((part) => !part || part === "." || part === ".."))
    return "unregistered module placement: source paths must be canonical";
  if (contentPaths.has(file) || configPaths.has(file) || contractPaths.has(file)) return null;
  if (mediaPaths.has(file)) return null;
  if (file.startsWith("public/")) return null;
  if (/^src\/(?:app|views|shell)\/.+/.test(file)) return null;
  if (file.startsWith("src/shared/")) {
    const [, , capability, ...rest] = file.split("/");
    if (sharedCapabilities.has(capability) && rest.length) return null;
    return "unregistered module placement: unknown shared capability";
  }
  if (file.startsWith("src/features/")) {
    const relative = file.slice("src/features/".length);
    if (!relative.includes("/"))
      return "unregistered module placement: feature code must live in an owned feature directory";
    if (featureFacades.has(relative)) return null;
    const [feature, layer, ...rest] = relative.split("/");
    if (!featureLayers.has(feature)) return "unregistered module placement: unknown feature";
    if (rest.length && featureLayers.get(feature)?.has(layer)) return null;
    return "unregistered module placement: unknown feature layer or undeclared facade";
  }
  return "unregistered module placement: unknown source root or unregistered resource";
}

/** G10: the only JavaScript files that stay; see docs/master-plan/target-state.md section 7. */
export const javascriptExceptions = new Set(["next.config.mjs", "postcss.config.mjs"]);

/** G10: reason a tracked file is forbidden JavaScript, or null. */
export function javascriptViolation(file: string): string | null {
  return /\.(?:[cm]?js|jsx)$/.test(file) && !javascriptExceptions.has(file)
    ? "JavaScript is forbidden outside the documented exceptions (G10)"
    : null;
}

/** G10 over a list of tracked file paths. */
export function javascriptViolations(files: string[]): string[] {
  return files.flatMap((file) => {
    const reason = javascriptViolation(file);
    return reason ? [`${file}: ${reason}`] : [];
  });
}

const within = (file: string, directory: string) => file.startsWith(`${directory}/`);

/** G1: presentation reaches adapters only by type or lazy `import()`, never a static runtime import. */
export function presentationAdapterViolation(
  from: string,
  to: string | undefined,
  link: { runtime: boolean; dynamic: boolean },
): string | null {
  return to &&
    /^src\/features\/[^/]+\/presentation\//.test(from) &&
    /^src\/features\/[^/]+\/adapters\//.test(to) &&
    link.runtime &&
    !link.dynamic
    ? "presentation cannot statically import adapters (G1); load them with import() or import types"
    : null;
}

/** G3: `src/app` composes views, shell, shared, config, content and registered feature entries. */
export function appImportViolation(from: string, to: string | undefined): string | null {
  if (!to || !within(from, "src/app")) return null;
  if (
    ["src/app", "src/views", "src/shell", "src/shared", "config", "content"].some((d) =>
      within(to, d),
    )
  )
    return null;
  if (within(to, "src/features") && publicEntries.has(to.slice("src/features/".length)))
    return null;
  return "src/app may import only views, shell, shared, config, content and registered feature entries (G3)";
}

/** G5: modules over this size, and the catalogue data, stay out of the client graph. */
export const clientModuleBudgetBytes = 20 * 1024;
const clientForbidden = new Set(["content/technologies.ts", "content/cv-public.json"]);
/** Transitional G5 exceptions owned by PF-M4-3 (split of the oversized scene modules). */
export const clientSizeExceptions = new Set([
  "src/features/hero/adapters/scene-runtime.ts",
  "src/features/solar-system/adapters/solar-system-engine.ts",
]);

export function clientReachViolation(to: string | undefined, bytes: number): string | null {
  if (!to) return null;
  if (clientForbidden.has(to)) return `client modules cannot reach ${to} (G5)`;
  if (bytes > clientModuleBudgetBytes && !clientSizeExceptions.has(to))
    return `client modules cannot reach ${to}, over 20 KB (G5)`;
  return null;
}

/** G9: registered renderer adapters beyond `shared/scene` and `features/*\/adapters/gpu`. */
export const rendererAdapters = new Set([
  // Transitional until the SceneHost migration (PF-M4-3 / M5): they still create the renderer.
  "src/features/hero/adapters/field-engine.ts",
  "src/features/solar-system/adapters/solar-system-engine.ts",
]);
/** G11: gsap leaves with PF-D2; these files are the remaining importers until then. */
export const gsapImporters = new Set([
  "src/features/hero/adapters/scene-runtime.ts",
  "src/features/tool-carousel/presentation/tool-carousel-client.tsx",
]);
/** G12: registered scene components that mount a continuous render loop. */
export const sceneComponents = new Set([
  "src/features/hero/presentation/hero-stage.tsx",
  "src/features/solar-system/presentation/ambient-field.tsx",
  "src/features/solar-system/presentation/solar-system.tsx",
]);

const lineOf = (source: string, index: number) => source.slice(0, index).split("\n").length;
const blank = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const layoutProperty = "(?:width|height|top|left|margin(?:-[a-z]+)?)";

function cssViolations(source: string): string[] {
  const css = blank(source);
  const found: string[] = [];
  for (const m of css.matchAll(/(?<![-\w])transition(?:-property)?\s*:\s*([^;}]*)/g)) {
    const line = lineOf(css, m.index);
    if (/(?<![-\w])all(?![-\w])/.test(m[1]))
      found.push(`${line}: transition: all is forbidden (G11)`);
    else if (new RegExp(`(?<![-\\w])${layoutProperty}(?![-\\w])`).test(m[1]))
      found.push(`${line}: transitions of layout properties are forbidden (G11)`);
  }
  for (const m of css.matchAll(/@keyframes\s+[\w-]+\s*\{/g)) {
    let depth = 1;
    let end = m.index + m[0].length;
    while (depth && end < css.length)
      depth += css[end++] === "{" ? 1 : css[end - 1] === "}" ? -1 : 0;
    const body = css.slice(m.index + m[0].length, end);
    if (new RegExp(`(?<![-\\w])${layoutProperty}\\s*:`).test(body))
      found.push(
        `${lineOf(css, m.index)}: keyframes animating layout properties are forbidden (G11)`,
      );
  }
  return found;
}

/** Text rules G6, G9, G11 and G12 for one tracked source or stylesheet; messages start with the line. */
export function sourceRuleViolations(file: string, source: string): string[] {
  if (!within(file, "src")) return [];
  if (file.endsWith(".css")) return cssViolations(source);
  const found: string[] = [];
  const hit = (pattern: RegExp, message: string) => {
    const match = pattern.exec(source);
    if (match) found.push(`${lineOf(source, match.index)}: ${message}`);
  };
  hit(/\bprocess\.env\b/, "process.env is read only in config/env.ts (G6)");
  const gpuAllowed =
    within(file, "src/shared/scene") ||
    /^src\/features\/[^/]+\/adapters\/gpu\//.test(file) ||
    rendererAdapters.has(file);
  if (!gpuAllowed)
    hit(
      /new\s+WebGLRenderer\b|getContext\(\s*["'`]webgl|\bOffscreenCanvas\b/,
      "GPU contexts are created only in registered scene adapters (G9)",
    );
  if (!gsapImporters.has(file))
    hit(/(?:\bfrom\s*|\bimport\s*\(\s*)["']gsap(?:\/[^"']*)?["']/, "gsap is forbidden (G11)");
  if (sceneComponents.has(file) && !/\busePageMotionPaused\b/.test(source))
    found.push("1: scene components must read usePageMotionPaused (G12)");
  if (file === "src/shared/motion/motion-storage.ts" && !/prefers-reduced-motion/.test(source))
    found.push("1: the shared motion pause state must honour prefers-reduced-motion (G12)");
  return found;
}
