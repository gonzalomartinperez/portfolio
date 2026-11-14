import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import { localePath, stripLocale } from "../../../config/locales.ts";
import {
  getTechnology,
  technologyCatalog,
  technologyNames,
} from "../../../content/technologies.ts";
import { numRuns } from "../../helpers/property-runs.ts";

const segment = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/).filter((value) => value !== "es");
const route = fc.array(segment, { maxLength: 4 }).map((segments) => `/${segments.join("/")}`);

test("property: locale routes round-trip shared paths and preserve URL suffixes", () => {
  fc.assert(
    fc.property(
      route,
      fc.constantFrom("en", "es"),
      fc.string(),
      fc.string(),
      (path, locale, query, hash) => {
        const suffix = `?q=${encodeURIComponent(query)}#${encodeURIComponent(hash)}`;
        const localized = localePath(locale, path);
        assert.equal(stripLocale(localized), path);
        const url = new URL(`${localized}${suffix}`, "https://example.com");
        assert.equal(url.searchParams.get("q"), query);
        assert.equal(decodeURIComponent(url.hash.slice(1)), hash);
        assert.equal(stripLocale(url.pathname), path);
      },
    ),
    { numRuns },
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
    { numRuns },
  );
});

test("property: technology slug lookup normalizes case and whitespace", () => {
  fc.assert(
    fc.property(fc.constantFrom(...technologyCatalog), (item) => {
      assert.equal(getTechnology(` \t${item.id.toUpperCase()}\n`), item);
      assert.equal(getTechnology(item.name), item);
      assert.deepEqual(technologyNames(technologyNames([item.id])), [item.name]);
    }),
    { numRuns },
  );
});
