import { highlightedTechnologyCatalog } from "@content/technologies";
import { expect, test } from "vitest";
import {
  mobileCatalogueIds,
  selectMobileCatalogue,
} from "../../src/features/hero/domain/mobile-catalogue.ts";

test("the phone catalogue is a curated set of 12 to 16 distinct brands", () => {
  expect(mobileCatalogueIds.length).toBeGreaterThanOrEqual(12);
  expect(mobileCatalogueIds.length).toBeLessThanOrEqual(16);
  expect(new Set(mobileCatalogueIds).size).toBe(mobileCatalogueIds.length);
});

test("every curated id is a highlighted brand and keeps the curated order", () => {
  const selected = selectMobileCatalogue(highlightedTechnologyCatalog);
  expect(selected.map((item) => item.id)).toEqual([...mobileCatalogueIds]);
  expect(selected.every((item) => item.kind === "brand")).toBe(true);
});

test("ids missing from the catalogue are skipped instead of throwing", () => {
  const [first, second] = highlightedTechnologyCatalog;
  expect(selectMobileCatalogue([first, second])).toEqual([]);
  const langchain = highlightedTechnologyCatalog.filter(({ id }) => id === "langchain");
  expect(selectMobileCatalogue(langchain).map((item) => item.id)).toEqual(["langchain"]);
});
