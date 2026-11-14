import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import { localePath, stripLocale } from "../../../config/locales.ts";
import {
  getTechnology,
  technologyCatalog,
  technologyNames,
} from "../../../content/technologies.ts";
import { numRuns, seed } from "../../helpers/property-runs.ts";

const segment = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/).filter((value) => value !== "es");
const route = fc.array(segment, { maxLength: 4 }).map((segments) => `/${segments.join("/")}`);

test("property: locale routes round-trip shared paths", () => {
  fc.assert(
    fc.property(route, fc.constantFrom("en", "es"), (path, locale) => {
      assert.equal(stripLocale(localePath(locale, path)), path);
    }),
    { numRuns, seed },
  );
});

test("property: locale switching normalizes prefixes exactly once", () => {
  fc.assert(
    fc.property(route, fc.constantFrom("en", "es"), (path, locale) => {
      const localized = localePath(locale, path);
      assert.equal(localePath(locale, stripLocale(localized)), localized);
      assert.equal(stripLocale(stripLocale(localized)), path);
      assert.equal(localized, locale === "es" ? `/es${path === "/" ? "" : path}` : path);
    }),
    { numRuns, seed },
  );
});

test("technology slug lookup normalizes case and whitespace for every catalogue item", () => {
  for (const item of technologyCatalog) {
    assert.equal(getTechnology(` \t${item.id.toUpperCase()}\n`), item, item.id);
    assert.equal(getTechnology(item.name), item, item.id);
    assert.deepEqual(technologyNames(technologyNames([item.id])), [item.name], item.id);
  }
});
