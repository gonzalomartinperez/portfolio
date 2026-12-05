import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";

/**
 * Facts-to-site test SKELETON (PF-D29, PF-M2-13). Full coverage is PF-M6-2.
 *
 * Facts source: `content/cv-public.json`, the public CV projection exported from the reviewed
 * facts. No private data is read. Each entry of `mappings` names one published numeral, the
 * pattern that finds it in the CV for each locale, and the patterns that find it in each
 * rendered-copy file. The checker compares the parsed values (locale separators and the
 * "+" / "more than" qualifier are normalised; the qualifier itself is not compared) and also
 * fails when a pattern no longer matches, so a rewritten sentence cannot silently drop out.
 *
 * Covered today: tenure, eval-suite size, eval scenarios, perpetual markets, swap tokens,
 * migrated promotions and cooperative membership (OD-76 public figures included).
 * Not covered yet (PF-M6-2): every other numeral, percentages, dates (the experience periods
 * and titles are already derived from the CV by `content/experience-facts.ts`, not copied),
 * employers, and the stack page counts.
 */

type Locale = "en" | "es";
type Patterns = Record<Locale, RegExp>;

interface Mapping {
  id: string;
  /** Where the fact lives in the CV snapshot, per locale. Group 1 is the numeral. */
  cv: Patterns;
  /** Rendered copy: file (with {locale}) and the per-locale pattern whose group 1 is the numeral. */
  site: { file: string; pattern: Patterns }[];
}

const mappings: Mapping[] = [
  {
    id: "years of experience",
    cv: { en: /with ([\d.,]+M?)\+ years/, es: /más de ([\d.,]+M?) años/ },
    site: [
      {
        file: "content/{locale}/profile.ts",
        pattern: {
          en: /experienceLength: "([\d.,]+M?)\+ years"/,
          es: /experienceLength: "Más de ([\d.,]+M?) años"/,
        },
      },
      {
        file: "content/{locale}/site.ts",
        pattern: { en: /"([\d.,]+M?)\+ years shipping/, es: /"Más de ([\d.,]+M?) años llevando/ },
      },
    ],
  },
  {
    id: "eval suite cases",
    cv: { en: /\(([\d.,]+M?)\+ cases\)/, es: /\(([\d.,]+M?)\+ casos\)/ },
    site: [
      {
        file: "content/{locale}/profile.ts",
        pattern: { en: /([\d.,]+M?)\+ case eval suite/, es: /más de ([\d.,]+M?) casos/ },
      },
      {
        file: "content/{locale}/experience.ts",
        pattern: { en: /\(([\d.,]+M?)\+ cases, 90%/, es: /\(([\d.,]+M?)\+ casos, 90%/ },
      },
    ],
  },
  {
    id: "eval scenarios",
    cv: { en: /([\d.,]+M?)\+ scenarios replicated/, es: /([\d.,]+M?)\+ escenarios replicados/ },
    site: [
      {
        file: "content/{locale}/experience.ts",
        pattern: {
          en: /([\d.,]+M?)\+ scenarios replicated/,
          es: /más de ([\d.,]+M?) escenarios replicados/,
        },
      },
    ],
  },
  {
    id: "perpetual markets",
    cv: { en: /perpetual markets \(([\d.,]+M?)\+/, es: /perpetuos \(([\d.,]+M?)\+/ },
    site: [
      {
        file: "content/{locale}/experience.ts",
        pattern: {
          en: /([\d.,]+M?)\+ perpetual markets/,
          es: /más de ([\d.,]+M?) mercados de perpetuos/,
        },
      },
      {
        file: "content/{locale}/site.ts",
        pattern: {
          en: /value: "([\d.,]+M?)\+",\s+label: "perpetual markets/,
          es: /value: "([\d.,]+M?)\+",\s+label: "mercados de perpetuos/,
        },
      },
    ],
  },
  {
    id: "swap tokens",
    cv: { en: /across ([\d.,]+M?)\+ tokens/, es: /con ([\d.,]+M?)\+ tokens/ },
    site: [
      {
        file: "content/{locale}/experience.ts",
        pattern: { en: /across ([\d.,]+M?)\+ tokens/, es: /más de ([\d.,]+M?) tokens/ },
      },
      {
        file: "content/{locale}/site.ts",
        pattern: { en: /across ([\d.,]+M?)\+ tokens/, es: /más de ([\d.,]+M?) tokens/ },
      },
    ],
  },
  {
    id: "migrated promotions",
    cv: { en: /ingested ([\d.,]+M?)\+ historical/, es: /ingirió ([\d.,]+M?)\+ promociones/ },
    site: [
      {
        file: "content/{locale}/experience.ts",
        pattern: {
          en: /ingested ([\d.,]+M?)\+ historical/,
          es: /ingirió ([\d.,]+M?)\+ promociones/,
        },
      },
    ],
  },
  {
    id: "cooperative members",
    cv: { en: /\(([\d.,]+M?)\+ members\)/, es: /\(([\d.,]+M?)\+ asociados\)/ },
    site: [
      {
        file: "content/{locale}/experience.ts",
        pattern: { en: /([\d.,]+M?)\+ members/, es: /sucursales, ([\d.,]+M)\+ "/ },
      },
    ],
  },
];

const locales: Locale[] = ["en", "es"];
const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");

/** Locale-neutral numeral: "4.500" (es) and "4,500" (en) both become "4500"; "2,5" becomes "2.5". */
function parseNumeral(raw: string, locale: Locale): string {
  return locale === "es"
    ? raw.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")
    : raw.replace(/,(?=\d{3}\b)/g, "");
}

interface FactsSources {
  /** CV snapshot text per locale. */
  cv: Record<Locale, string>;
  /** Rendered-copy file text by path (with the locale substituted). */
  site: Record<string, string>;
}

/** Returns one message per mismatch or unfindable numeral; empty when everything agrees. */
function checkFacts(sources: FactsSources, table: Mapping[] = mappings): string[] {
  const problems: string[] = [];
  for (const mapping of table) {
    for (const locale of locales) {
      const fact = sources.cv[locale].match(mapping.cv[locale])?.[1];
      if (!fact) {
        problems.push(`${mapping.id} [${locale}]: fact not found in the CV snapshot`);
        continue;
      }
      for (const { file, pattern } of mapping.site) {
        const path = file.replace("{locale}", locale);
        const shown = sources.site[path]?.match(pattern[locale])?.[1];
        if (!shown) {
          problems.push(`${mapping.id} [${locale}]: numeral not found in ${path}`);
        } else if (parseNumeral(shown, locale) !== parseNumeral(fact, locale)) {
          problems.push(`${mapping.id} [${locale}]: ${path} shows ${shown}, CV says ${fact}`);
        }
      }
    }
  }
  return problems;
}

function loadSources(): FactsSources {
  const cv = JSON.parse(read("content/cv-public.json")).locales;
  const site: Record<string, string> = {};
  for (const { site: targets } of mappings) {
    for (const { file } of targets) {
      for (const locale of locales) {
        const path = file.replace("{locale}", locale);
        site[path] ??= read(path);
      }
    }
  }
  return {
    cv: { en: JSON.stringify(cv.en), es: JSON.stringify(cv.es) },
    site,
  };
}

test("published numerals agree with the CV facts snapshot in EN and ES", () => {
  assert.deepEqual(checkFacts(loadSources()), []);
});

test("the checker fails on an injected wrong number in the site copy", () => {
  const sources = loadSources();
  const target = "content/en/experience.ts";
  assert.ok(sources.site[target].includes("500+ perpetual markets"));
  const mutated = {
    ...sources,
    site: {
      ...sources.site,
      [target]: sources.site[target].replace("500+ perpetual markets", "600+ perpetual markets"),
    },
  };
  const problems = checkFacts(mutated);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /perpetual markets \[en\].*shows 600, CV says 500/);
});

test("the checker fails on an injected wrong number in the Spanish copy and in the CV", () => {
  const sources = loadSources();
  const es = "content/es/profile.ts";
  const wrongCopy = {
    ...sources,
    site: { ...sources.site, [es]: sources.site[es].replace("4.500", "5.500") },
  };
  assert.match(
    checkFacts(wrongCopy).join("\n"),
    /eval suite cases \[es\].*shows 5\.500, CV says 4\.500/,
  );
  const wrongFact = {
    ...sources,
    cv: { ...sources.cv, en: sources.cv.en.replace("(4,500+ cases)", "(3,500+ cases)") },
  };
  assert.match(
    checkFacts(wrongFact).join("\n"),
    /eval suite cases \[en\].*shows 4,500, CV says 3,500/,
  );
});

test("the checker fails when a mapped numeral disappears from the copy", () => {
  const sources = loadSources();
  const target = "content/en/site.ts";
  const removed = {
    ...sources,
    site: { ...sources.site, [target]: sources.site[target].replace("150+ tokens", "many tokens") },
  };
  assert.match(
    checkFacts(removed).join("\n"),
    /swap tokens \[en\]: numeral not found in content\/en\/site\.ts/,
  );
});

test("the numeral parser normalises locale separators", () => {
  assert.equal(parseNumeral("4.500", "es"), "4500");
  assert.equal(parseNumeral("4,500", "en"), "4500");
  assert.equal(parseNumeral("2,5", "es"), "2.5");
  assert.equal(parseNumeral("2.5", "en"), "2.5");
  assert.equal(parseNumeral("2,7M", "es"), "2.7M");
});
