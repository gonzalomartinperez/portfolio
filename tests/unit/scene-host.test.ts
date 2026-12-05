import assert from "node:assert/strict";
import { test } from "vitest";
import { heroOwnsMotion, sceneModeFor, scenePath } from "../../src/shared/scene/scene-host.ts";

test("the live scene runs only on Home, Stack, Work and the assistant in both locales", () => {
  for (const path of ["/", "/stack", "/work", "/work/filomena", "/assistant"]) {
    assert.equal(sceneModeFor(path), "live", path);
    assert.equal(sceneModeFor(path === "/" ? "/es" : `/es${path}`), "live", `/es${path}`);
  }
});

test("reading routes, the 404 and unknown paths show the poster", () => {
  for (const path of ["/cv", "/education", "/contact", "/about", "/missing", "/_not-found"]) {
    assert.equal(sceneModeFor(path), "poster", path);
    assert.equal(sceneModeFor(`/es${path}`), "poster", `/es${path}`);
  }
  assert.equal(sceneModeFor("/work/a/b"), "poster");
  assert.equal(sceneModeFor("/estimate"), "poster");
  assert.equal(sceneModeFor(null), "live");
});

test("paths are normalised and only Home hands motion to the hero", () => {
  assert.equal(scenePath("/es/"), "/");
  assert.equal(scenePath("/es/work/"), "/work");
  assert.equal(scenePath("/estack"), "/estack");
  assert.equal(heroOwnsMotion("/es"), true);
  assert.equal(heroOwnsMotion("/stack"), false);
});
