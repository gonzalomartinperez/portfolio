import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import type { Technology } from "../../../content/technologies.ts";
import {
  type CatalogueGroup,
  filterCatalogue,
} from "../../../src/features/technology-catalogue/domain/query.ts";
import { buildCarouselRows } from "../../../src/features/tool-carousel/domain/rows.ts";
import { numRuns, seed } from "../../helpers/property-runs.ts";

const technology: fc.Arbitrary<Technology> = fc.record({
  id: fc.string(),
  name: fc.oneof(fc.string(), fc.constantFrom("Café", "Éléphant", "AI", "TypeScript")),
  category: fc.constantFrom("languages", "ai", "delivery"),
  kind: fc.constantFrom("brand", "concept"),
  status: fc.constantFrom("applied", "developing"),
  aliases: fc.array(fc.string(), { maxLength: 3 }),
  evidence: fc.array(fc.record({ label: fc.string() }), { maxLength: 3 }),
});
const groups: fc.Arbitrary<CatalogueGroup[]> = fc.uniqueArray(
  fc.record({
    id: fc.string(),
    name: fc.string(),
    evidence: fc.string(),
    technologies: fc.array(technology, { maxLength: 10 }),
  }),
  { selector: (group) => group.id, maxLength: 5 },
);
const query = fc.oneof(fc.string(), fc.constantFrom("a", "ai", "", "é", "LANGUAGES"));

test("property: catalogue filtering is idempotent", () => {
  fc.assert(
    fc.property(groups, query, fc.boolean(), (input, query, restrictCategory) => {
      const category = restrictCategory ? (input[0]?.id ?? "missing") : "";
      const filtered = filterCatalogue(input, query, category);
      assert.deepEqual(filterCatalogue(filtered, query, category), filtered);
    }),
    { numRuns, seed },
  );
});

test("property: catalogue filtering preserves subset order and input", () => {
  fc.assert(
    fc.property(groups, query, fc.boolean(), (input, query, restrictCategory) => {
      const before = JSON.stringify(input);
      const category = restrictCategory ? (input[0]?.id ?? "missing") : "";
      const result = filterCatalogue(input, query, category);
      let previousGroup = -1;
      for (const group of result) {
        const index = input.findIndex((candidate) => candidate.id === group.id);
        assert.ok(index > previousGroup);
        previousGroup = index;
        if (category) assert.equal(group.id, category);
        assert.ok(group.technologies.length > 0);
        let previousItem = -1;
        for (const item of group.technologies) {
          const itemIndex = input[index].technologies.indexOf(item, previousItem + 1);
          assert.ok(itemIndex > previousItem);
          previousItem = itemIndex;
        }
      }
      assert.equal(JSON.stringify(input), before);
    }),
    { numRuns, seed },
  );
});

test("property: empty catalogue filters retain every nonempty group", () => {
  fc.assert(
    fc.property(groups, (input) => {
      assert.deepEqual(
        filterCatalogue(input, " \t\n", ""),
        input.filter((group) => group.technologies.length > 0).map((group) => ({ ...group })),
      );
    }),
    { numRuns, seed },
  );
});

test("property: catalogue queries ignore surrounding whitespace case and accents", () => {
  fc.assert(
    fc.property(groups, query, (input, query) => {
      const normalized = query
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      assert.deepEqual(
        filterCatalogue(input, ` \t${query}\n`, ""),
        filterCatalogue(input, normalized, ""),
      );
    }),
    { numRuns, seed },
  );
});

test("property: catalogue finds technology names slugs aliases and evidence", () => {
  fc.assert(
    fc.property(technology, (item) => {
      const input = [{ id: "group", name: "Group", evidence: "", technologies: [item] }];
      for (const term of [
        item.name,
        item.id,
        ...(item.aliases ?? []),
        ...item.evidence.map((e) => e.label),
        "Group",
      ]) {
        assert.deepEqual(filterCatalogue(input, term, "group"), input);
      }
    }),
    { numRuns, seed },
  );
});

test("property: carousel rows partition grouped input exactly once", () => {
  fc.assert(
    fc.property(fc.array(technology, { maxLength: 60 }), (input) => {
      // The caller supplies each category once; IDs distinguish even otherwise identical items.
      const identified = input.map((item, index) => ({ ...item, id: String(index) }));
      const categories = [...new Set(identified.map((item) => item.category))].map((id) => ({
        id,
      }));
      const before = JSON.stringify(identified);
      const rows = buildCarouselRows(identified, categories);
      assert.equal(rows.length, 2);
      assert.deepEqual(
        rows
          .flat()
          .map((item) => item.id)
          .sort(),
        identified.map((item) => item.id).sort(),
      );
      for (const item of rows.flat()) {
        const original = identified[Number(item.id)];
        assert.deepEqual(item, {
          id: original.id,
          name: original.name,
          category: original.category,
          icon: original.icon,
        });
      }
      assert.equal(JSON.stringify(identified), before);
    }),
    { numRuns, seed },
  );
});
