import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import { academicCatalogue, academicEntry } from "../../../content/academic-catalogue.ts";
import { getTechnology, technologyCatalog } from "../../../content/technologies.ts";
import { exportCv, inlineRuns, safeLink } from "../../../tools/export-cv.mjs";
import { numRuns, seed } from "../../helpers/property-runs.ts";

// Known rejections: assertions and URL parsing. Never `undefined.map`-style crashes here.
const strictTypeErrors = [/^Invalid URL$/];
// exportCv does not validate the JSON shape up front, so malformed documents reach property
// reads on null or undefined. Only these named reads are tolerated; any other crash fails.
const structuralReads = [
  ...strictTypeErrors,
  /^Cannot read properties of (?:null|undefined) \(reading '(?:schemaVersion|map|id|entries|blocks|title|hidden)'\)$/,
];

function parseOrReject<T>(parse: () => T, knownTypeErrors = strictTypeErrors): T | undefined {
  try {
    return parse();
  } catch (error) {
    assert.ok(
      error instanceof assert.AssertionError ||
        (error instanceof TypeError && knownTypeErrors.some((known) => known.test(error.message))),
      `unexpected rejection: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`,
    );
    return undefined;
  }
}

function assertSafeLinks(value: unknown): void {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "href") {
      assert.equal(typeof child, "string");
      if (child) assert.equal(new URL(String(child)).protocol, "https:");
    } else assertSafeLinks(child);
  }
}

const link = fc.oneof(
  fc.string(),
  fc.webUrl(),
  fc.constantFrom(
    "javascript:alert(1)",
    "data:text/html,test",
    "https://user:pass@example.com",
    "https://example.com/path?q=1#x",
    "https://a.notion.site/page",
  ),
);

test("property: evidence URL normalization is idempotent and HTTPS-only", () => {
  fc.assert(
    fc.property(link, (input) => {
      const result = parseOrReject(() => safeLink(input));
      if (result === undefined) return;
      assert.equal(safeLink(result), result);
      if (result) {
        const url = new URL(result);
        assert.equal(url.protocol, "https:");
        assert.equal(url.username, "");
        assert.equal(url.password, "");
      }
    }),
    { numRuns, seed },
  );
});

test("property: CV inline parser fuzzing rejects safely and emits only safe links", () => {
  fc.assert(
    fc.property(
      fc.oneof(
        fc.string(),
        link.map((href) => `<a href="${href}">text</a>`),
      ),
      (html) => {
        const runs = parseOrReject(() => inlineRuns(html));
        if (runs !== undefined) assertSafeLinks(runs);
      },
    ),
    { numRuns, seed },
  );
});

test("property: CV snapshot arbitrary JSON rejects with known error types", () => {
  fc.assert(
    fc.property(fc.jsonValue(), fc.jsonValue(), (source, facts) => {
      const result = parseOrReject(() => exportCv(source, facts), structuralReads);
      if (result !== undefined) assertSafeLinks(result);
    }),
    {
      numRuns,
      seed,
      examples: [
        [null, null],
        [{ schemaVersion: 1 }, { schemaVersion: 1 }],
      ],
    },
  );
});

test("property: CV snapshot structured fuzzing never exports unsafe links", () => {
  fc.assert(
    fc.property(link, fc.string(), fc.jsonValue(), (href, html, malformedSection) => {
      const source = {
        schemaVersion: 1,
        revision: "test",
        identityRef: "identity",
        headlines: { general: "Test" },
        summaries: { general: html },
        sectionOrder: ["experience", "skills", "education", "projects"],
        sections: ["experience", "skills", "education", "projects"].map((id) => ({
          id,
          title: "Test",
          entries: [
            {
              id: "entry",
              factRef: "entry",
              blocks: [{ id: "block", kind: "paragraph", evidenceRefs: [], html }],
            },
          ],
        })),
      };
      const facts = {
        schemaVersion: 1,
        revision: "test",
        facts: [
          { id: "identity", status: "confirmed", fields: { name: "Gonzalo Martin Perez" } },
          { id: "entry", status: "confirmed", fields: { name: "Test", website: { url: href } } },
        ],
      };
      const result = parseOrReject(() => exportCv(source, facts), structuralReads);
      if (result !== undefined) assertSafeLinks(result);
      const malformed = parseOrReject(
        () => exportCv({ ...source, sections: [malformedSection] }, facts),
        structuralReads,
      );
      if (malformed !== undefined) assertSafeLinks(malformed);
    }),
    {
      numRuns,
      seed,
      examples: [
        ["https://example.com", "plain text", null],
        ["javascript:alert(1)", "plain text", {}],
        ["data:text/html,test", "plain text", {}],
      ],
    },
  );
});

test("property: content identifier fuzzing returns known entries or explicit rejection", () => {
  fc.assert(
    fc.property(
      fc.oneof(
        fc.string(),
        fc.constantFrom(
          ...academicCatalogue.map((item) => item.id),
          ...technologyCatalog.map((item) => item.id),
        ),
      ),
      (id) => {
        const technology = getTechnology(id);
        if (technology !== undefined) assert.ok(technologyCatalog.includes(technology));
        const expected = academicCatalogue.find((item) => item.id === id);
        if (expected) assert.equal(academicEntry(id), expected);
        else
          assert.throws(() => academicEntry(id), {
            name: "Error",
            message: `Unknown academic course: ${id}`,
          });
      },
    ),
    { numRuns, seed },
  );
});
