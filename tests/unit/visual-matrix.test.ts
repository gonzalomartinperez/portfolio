import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "vitest";
import { excludePixelBaselines } from "../../tools/browser-ci-planner.ts";
import { visualCases, visualRoutes } from "../browser/visual-matrix.ts";

test("visual matrix is 6-10 routes and 40-60 uniquely named snapshots", () => {
  const cases = visualCases();
  assert.ok(visualRoutes.length >= 6 && visualRoutes.length <= 10);
  assert.ok(cases.length >= 40 && cases.length <= 60, `got ${cases.length}`);
  assert.equal(new Set(cases.map((item) => item.name)).size, cases.length);
});

test("every route covers both themes, both standard widths and a reduced-motion variant", () => {
  for (const route of visualRoutes) {
    const own = visualCases().filter((item) => item.route === route);
    for (const theme of ["dark", "light"]) {
      for (const width of [390, 1280]) {
        assert.ok(
          own.some((item) => item.theme === theme && item.width === width && !item.reducedMotion),
        );
      }
    }
    assert.equal(own.filter((item) => item.reducedMotion).length, 1);
  }
  assert.ok(visualRoutes.some((route) => route.path.startsWith("/es")));
  const widths = new Set(visualCases().map((item) => item.width));
  for (const width of [320, 390, 768, 1280, 1920]) assert.ok(widths.has(width));
});

test("committed baselines are either absent or exactly the matrix", () => {
  const directory = "tests/browser/__screenshots__/visual";
  const present = existsSync(directory)
    ? readdirSync(directory).filter((file) => file.endsWith(".png"))
    : [];
  if (present.length === 0) return;
  assert.deepEqual(
    present.sort(),
    visualCases()
      .map((item) => item.name)
      .sort(),
  );
});

test("the visual project is isolated from the default projects and PR lanes", async () => {
  process.env.VISUAL = "1";
  const { default: config } = await import("../../playwright.config.ts");
  const projects = config.projects ?? [];
  const visual = projects.find((project) => project.name === "visual");
  assert.equal(visual?.testMatch, "visual.spec.ts");
  assert.match(String(visual?.snapshotPathTemplate), /__screenshots__\/\{projectName\}\//);
  for (const name of ["desktop", "mobile"]) {
    assert.ok(
      [projects.find((project) => project.name === name)?.testIgnore]
        .flat()
        .includes("visual.spec.ts"),
    );
  }
  const file = "tests/browser/visual.spec.ts";
  const entry = (name: string) => ({ file: name, identity: name, project: "p", selector: name });
  const kept = excludePixelBaselines([entry(file), entry("tests/browser/routes.spec.ts")]);
  assert.deepEqual(kept, [entry("tests/browser/routes.spec.ts")]);
});
