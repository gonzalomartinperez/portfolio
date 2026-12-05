import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { inlineScripts, measureDirectory, summarize } from "../../tools/csp-inline-scripts.ts";

const theme = `try{localStorage.getItem("theme")}catch(e){}`;
const flight = (n: number) => `self.__next_f.push([1,"chunk-${n}"])`;
const page = (...bodies: string[]) =>
  bodies.map((body) => `<script>${body}</script>`).join("") +
  `<script src="/_next/static/a.js"></script>`;

describe("inlineScripts", () => {
  test("hashes inline scripts the way CSP does and skips external ones", () => {
    const found = inlineScripts(page(theme));
    expect(found).toHaveLength(1);
    expect(found[0]?.hash).toBe(`sha256-${createHash("sha256").update(theme).digest("base64")}`);
    expect(found[0]?.bytes).toBe(theme.length);
  });

  test("classifies theme bootstrap, flight payload, JSON-LD and other scripts", () => {
    const html =
      `<script>${theme}</script><script>${flight(1)}</script>` +
      `<script>(self.__next_f=self.__next_f||[]).push([0])</script>` +
      `<script type="application/ld+json">{"@type":"Person"}</script><script>x()</script>`;
    expect(inlineScripts(html).map((script) => script.kind)).toEqual([
      "theme-bootstrap",
      "flight-payload",
      "flight-payload",
      "json-ld",
      "other",
    ]);
  });

  test("returns nothing for a page without inline scripts", () => {
    expect(inlineScripts(`<script src="/a.js"></script><p>hi</p>`)).toEqual([]);
  });
});

describe("summarize", () => {
  test("counts distinct hashes, the ones shared by pages and the page-unique ones", () => {
    const pages = new Map([
      ["/a", inlineScripts(page(theme, flight(1)))],
      ["/b", inlineScripts(page(theme, flight(2)))],
      ["/c", inlineScripts(page(theme, flight(3)))],
    ]);
    expect(summarize(pages)).toEqual({
      pages: 3,
      tags: 6,
      distinctHashes: 4,
      sharedByManyPages: 1,
      pageUnique: 3,
      pageUniqueBytes: 3 * flight(1).length,
    });
  });

  test("an empty site has an empty report", () => {
    expect(summarize(new Map())).toEqual({
      pages: 0,
      tags: 0,
      distinctHashes: 0,
      sharedByManyPages: 0,
      pageUnique: 0,
      pageUniqueBytes: 0,
    });
  });
});

describe("measureDirectory", () => {
  test("walks nested html files and ignores other files", () => {
    const root = mkdtempSync(path.join(tmpdir(), "csp-"));
    mkdirSync(path.join(root, "es"));
    writeFileSync(path.join(root, "index.html"), page(theme, flight(1)));
    writeFileSync(path.join(root, "es", "index.html"), page(theme, flight(2)));
    writeFileSync(path.join(root, "notes.txt"), page(flight(3)));
    expect(measureDirectory(root)).toMatchObject({
      pages: 2,
      tags: 4,
      distinctHashes: 3,
      sharedByManyPages: 1,
      pageUnique: 2,
    });
  });
});
