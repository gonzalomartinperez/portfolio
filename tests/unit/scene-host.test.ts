import assert from "node:assert/strict";
import { test } from "vitest";
import { workPaths } from "../../config/routes.ts";
import { heroOwnsMotion, sceneModeFor, scenePath } from "../../src/shared/scene/scene-host.ts";

test("the live scene runs only on Home, Stack, Work and the assistant in both locales", () => {
  for (const path of ["/", "/stack", "/work", "/work/filomena", "/assistant"]) {
    assert.equal(sceneModeFor(path, workPaths), "live", path);
    assert.equal(
      sceneModeFor(path === "/" ? "/es" : `/es${path}`, workPaths),
      "live",
      `/es${path}`,
    );
  }
});

test("reading routes, the 404 and unknown paths show the poster", () => {
  for (const path of ["/cv", "/education", "/contact", "/about", "/missing", "/_not-found"]) {
    assert.equal(sceneModeFor(path, workPaths), "poster", path);
    assert.equal(sceneModeFor(`/es${path}`, workPaths), "poster", `/es${path}`);
  }
  assert.equal(sceneModeFor("/work/a/b", workPaths), "poster");
  assert.equal(sceneModeFor("/estimate", workPaths), "poster");
  assert.equal(sceneModeFor(null, workPaths), "live");
});

test("paths are normalised and only Home hands motion to the hero", () => {
  assert.equal(scenePath("/es/"), "/");
  assert.equal(scenePath("/es/work/"), "/work");
  assert.equal(scenePath("/estack"), "/estack");
  assert.equal(heroOwnsMotion("/es"), true);
  assert.equal(heroOwnsMotion("/stack"), false);
});

test("only registered work pages are live; an unknown slug is a poster route", () => {
  for (const path of ["/work/pequeverso", "/work/filomena", "/work/filomena/"]) {
    assert.equal(sceneModeFor(path, workPaths), "live", path);
    assert.equal(sceneModeFor(`/es${path}`, workPaths), "live", `/es${path}`);
  }
  for (const path of ["/work/nope", "/work/nope/", "/work/filomena/extra", "/work/Filomena"]) {
    assert.equal(sceneModeFor(path, workPaths), "poster", path);
    assert.equal(sceneModeFor(`/es${path}`, workPaths), "poster", `/es${path}`);
  }
});
