import { describe, expect, test } from "vitest";
import {
  configPaths,
  contentPaths,
  contractPaths,
  isNeutralShared,
  isSharedPresentation,
  javascriptViolation,
  javascriptViolations,
  mediaPaths,
  placementViolation,
  publicEntries,
} from "../../tools/architecture-policy.ts";

const canonical = "unregistered module placement: source paths must be canonical";
const unknownShared = "unregistered module placement: unknown shared capability";
const feature =
  "unregistered module placement: feature code must live in an owned feature directory";
const unknownFeature = "unregistered module placement: unknown feature";
const unknownLayer = "unregistered module placement: unknown feature layer or undeclared facade";
const unknownRoot = "unregistered module placement: unknown source root or unregistered resource";

describe("placementViolation", () => {
  test.each(["", "a//b", "./a", "a/./b", "a/../b", "../a", "a/", "/a"])(
    "rejects the non-canonical path %j",
    (file) => {
      expect(placementViolation(file)).toBe(canonical);
    },
  );

  test("accepts every registered content, config, contract and media path", () => {
    for (const registry of [contentPaths, configPaths, contractPaths, mediaPaths]) {
      for (const file of registry) expect(placementViolation(file)).toBeNull();
    }
  });

  test("accepts public assets and app, views and shell sources", () => {
    for (const file of [
      "public/fonts/a.woff2",
      "src/app/page.tsx",
      "src/views/hero.tsx",
      "src/shell/header.tsx",
    ]) {
      expect(placementViolation(file)).toBeNull();
    }
  });

  test("requires something under app, views and shell", () => {
    for (const root of ["app", "views", "shell"]) {
      expect(placementViolation(`src/${root}/`)).toBe(canonical);
      expect(placementViolation(`src/${root}`)).toBe(unknownRoot);
    }
    expect(placementViolation("xsrc/app/page.tsx")).toBe(unknownRoot);
    expect(placementViolation("src/appx/page.tsx")).toBe(unknownRoot);
  });

  test("accepts files inside every shared capability and rejects the rest", () => {
    for (const capability of [
      "ui",
      "styles",
      "motion",
      "identity",
      "technology",
      "navigation",
      "contact",
      "editorial",
    ]) {
      expect(placementViolation(`src/shared/${capability}/file.ts`)).toBeNull();
      expect(placementViolation(`src/shared/${capability}/deep/file.ts`)).toBeNull();
      expect(placementViolation(`src/shared/${capability}`)).toBe(unknownShared);
    }
    expect(placementViolation("src/shared/misc/file.ts")).toBe(unknownShared);
    expect(placementViolation("src/shared/file.ts")).toBe(unknownShared);
  });

  test("accepts declared feature layers and facades", () => {
    const layers: Record<string, string[]> = {
      analytics: ["domain", "application", "adapters"],
      "architecture-diagrams": ["domain", "presentation"],
      assistant: ["domain", "application", "adapters", "presentation"],
      hero: ["domain", "adapters", "presentation"],
      "project-gallery": ["domain", "presentation"],
      "solar-system": ["domain", "adapters", "presentation"],
      "technology-catalogue": ["domain", "presentation"],
      "tool-carousel": ["domain", "presentation"],
    };
    for (const [name, declared] of Object.entries(layers)) {
      for (const layer of declared) {
        expect(placementViolation(`src/features/${name}/${layer}/file.ts`)).toBeNull();
      }
      expect(placementViolation(`src/features/${name}/extra/file.ts`)).toBe(unknownLayer);
      expect(placementViolation(`src/features/${name}/domain`)).toBe(unknownLayer);
    }
    for (const facade of [
      "analytics/entry.tsx",
      "analytics/config.ts",
      "assistant/entry.tsx",
      "solar-system/texture-data.ts",
    ]) {
      expect(placementViolation(`src/features/${facade}`)).toBeNull();
    }
    expect(placementViolation("src/features/hero/entry.tsx")).toBe(unknownLayer);
  });

  test("rejects loose feature files, unknown features and unknown roots", () => {
    expect(placementViolation("src/features/file.ts")).toBe(feature);
    expect(placementViolation("src/features/mystery/domain/file.ts")).toBe(unknownFeature);
    expect(placementViolation("src/other/file.ts")).toBe(unknownRoot);
    expect(placementViolation("README.md")).toBe(unknownRoot);
    expect(placementViolation("content/unregistered.ts")).toBe(unknownRoot);
    expect(placementViolation("config/unregistered.ts")).toBe(unknownRoot);
    expect(placementViolation("media/unregistered.png")).toBe(unknownRoot);
    expect(placementViolation("xpublic/file.png")).toBe(unknownRoot);
  });
});

describe("path classifiers", () => {
  test("isSharedPresentation matches only the presentation capabilities at the source root", () => {
    for (const capability of [
      "ui",
      "identity",
      "technology",
      "navigation",
      "contact",
      "editorial",
    ]) {
      expect(isSharedPresentation(`src/shared/${capability}/a.ts`)).toBe(true);
      expect(isSharedPresentation(`x/src/shared/${capability}/a.ts`)).toBe(false);
      expect(isSharedPresentation(`src/shared/${capability}x/a.ts`)).toBe(false);
    }
    expect(isSharedPresentation("src/shared/styles/a.css")).toBe(false);
    expect(isSharedPresentation("src/shared/motion/a.ts")).toBe(false);
  });

  test("isNeutralShared matches only ui, styles and motion at the source root", () => {
    for (const capability of ["ui", "styles", "motion"]) {
      expect(isNeutralShared(`src/shared/${capability}/a.ts`)).toBe(true);
      expect(isNeutralShared(`x/src/shared/${capability}/a.ts`)).toBe(false);
      expect(isNeutralShared(`src/shared/${capability}x/a.ts`)).toBe(false);
    }
    expect(isNeutralShared("src/shared/identity/a.ts")).toBe(false);
  });

  test("public entries are all inside a declared feature layer or facade", () => {
    for (const entry of publicEntries) {
      expect(placementViolation(`src/features/${entry}`)).toBeNull();
    }
  });

  test("G10 forbids JavaScript files except the two documented configs", () => {
    for (const file of ["next.config.mjs", "postcss.config.mjs", "tools/a.ts", "a.json", "b.mjsx"])
      expect(javascriptViolation(file)).toBeNull();
    for (const file of ["tools/a.mjs", "a.js", "src/b.cjs", "src/c.jsx", "next.config.js"])
      expect(javascriptViolation(file)).toMatch(/G10/);
  });

  test("G10 reports each forbidden tracked file with its path", () => {
    expect(javascriptViolations(["a.ts", "tools/a.mjs", "next.config.mjs", ""])).toEqual([
      "tools/a.mjs: JavaScript is forbidden outside the documented exceptions (G10)",
    ]);
  });
});
