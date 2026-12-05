import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** Approved source and facts are untrusted JSON; every field is asserted before it is published. */
// biome-ignore lint/suspicious/noExplicitAny: validated by assertions at runtime
type Json = any;

const requiredSectionIds = ["experience", "skills", "education", "projects"];
/** Published only while the approved source keeps them visible; a shorter CV may omit them. */
const optionalSectionIds = ["languages", "certifications"];
const sectionIds = [...requiredSectionIds, ...optionalSectionIds];
const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const decode = (text: string) =>
  text.replace(/&([a-z]+);/g, (match: string, name: string) => entities[name] ?? match);
const localized = (value: Json, locale: string) =>
  value && typeof value === "object" && !Array.isArray(value) && "en" in value && "es" in value
    ? value[locale]
    : value;

export function safeLink(value?: string | null) {
  if (!value) return "";
  const url = new URL(value);
  assert.equal(url.protocol, "https:", "Only HTTPS evidence links are exportable");
  assert(!url.username && !url.password, "Credentials are not public evidence");
  assert(
    !["notion.site", "notion.so", "notion.com", "rxresu.me", "reactive-resume.com"].some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    ),
    "External resume dependency",
  );
  return url.href;
}

export function inlineRuns(html: string) {
  const runs: { text: string; bold: boolean; href: string }[] = [];
  let bold = false;
  let href = "";
  for (const token of html.match(/<[^>]*>|[^<]+/g) ?? []) {
    if (!token.startsWith("<")) {
      runs.push({ text: decode(token), bold, href });
    } else if (token === "<strong>") bold = true;
    else if (token === "</strong>") bold = false;
    else if (token === "</a>") href = "";
    else if (/^<a\s/.test(token)) {
      assert(
        /^<a href="[^"]+"(?: target="_blank")?(?: rel="noreferrer")?>$/.test(token),
        "Unsupported link markup",
      );
      href = safeLink((token.match(/href="([^"]+)"/) as RegExpMatchArray)[1]);
    } else assert(/^<\/?(?:p|li)>$/.test(token), `Unsupported editorial markup: ${token}`);
  }
  assert(!bold && !href, "Unclosed inline formatting");
  return runs;
}

export function exportCv(source: Json, facts: Json) {
  assert.equal(source.schemaVersion, 1);
  assert.equal(facts.schemaVersion, 1);
  assert.equal(source.revision, facts.revision, "Source revision differs from facts");
  const byId = new Map<string, Json>(facts.facts.map((fact: Json) => [fact.id, fact]));
  assert.equal(byId.size, facts.facts.length, "Duplicate fact IDs");
  const resolveFact = (id: string) => {
    const fact = byId.get(id);
    assert.equal(fact?.status, "confirmed", `Unconfirmed or missing fact: ${id}`);
    return fact.fields;
  };
  const identity = resolveFact(source.identityRef);
  assert.equal(identity.name, "Gonzalo Martin Perez");
  const locales = Object.fromEntries(
    ["en", "es"].map((locale) => {
      const text = (value: Json) => localized(value, locale) ?? "";
      const resolve = (html: string) =>
        inlineRuns(
          text(html).replace(/\{\{fact:([a-z0-9-]+)\}\}/g, (_: string, id: string) =>
            text(resolveFact(id).value),
          ),
        );
      return [
        locale,
        {
          name: identity.name,
          email: identity.email,
          location: text(identity.location),
          headline: text(source.headlines.general),
          summaryTitle: text(source.summaryTitle),
          summary: resolve(source.summaries.general),
          sections: source.sectionOrder
            .filter((id: string) => sectionIds.includes(id))
            .filter((id: string) => {
              const section = source.sections.find((item: Json) => item.id === id);
              return requiredSectionIds.includes(id) || (section && !section.hidden);
            })
            .map((id: string) => {
              const section = source.sections.find((item: Json) => item.id === id);
              assert(section && !section.hidden, `Missing public CV section: ${id}`);
              return {
                id,
                title: text(section.title),
                entries: section.entries
                  .filter((entry: Json) => !entry.hidden)
                  .map((entry: Json) => {
                    const fields = resolveFact(entry.factRef);
                    const website = text(fields.website);
                    return {
                      id: entry.id,
                      title: text(
                        fields.company ??
                          fields.school ??
                          fields.name ??
                          fields.language ??
                          fields.title,
                      ),
                      subtitle: text(
                        fields.position ?? fields.degree ?? fields.fluency ?? fields.issuer,
                      ),
                      details: [fields.period, fields.location, fields.grade, fields.date]
                        .filter(Boolean)
                        .map(text),
                      href: safeLink(website?.url),
                      keywords: fields.keywords ?? [],
                      blocks: entry.blocks.map((block: Json) => {
                        for (const evidence of block.evidenceRefs) resolveFact(evidence);
                        assert(["paragraph", "bullet"].includes(block.kind));
                        return { id: block.id, kind: block.kind, runs: resolve(block.html) };
                      }),
                    };
                  }),
              };
            }),
        },
      ];
    }),
  );
  return { schemaVersion: 1, revision: source.revision, locales };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checkOnly = process.argv[2] === "--check";
  const [sourcePath, factsPath, releasePath] = process.argv.slice(checkOnly ? 3 : 2);
  assert(
    sourcePath && factsPath && releasePath && process.argv.length === (checkOnly ? 6 : 5),
    "Usage: node tools/export-cv.ts [--check] <approved-editorial-json> <verified-facts-json> <reviewed-release-manifest>",
  );
  const sourceBytes = await readFile(sourcePath);
  const factsBytes = await readFile(factsPath);
  const result: ReturnType<typeof exportCv> & { provenance?: Json } = exportCv(
    JSON.parse(sourceBytes.toString("utf8")),
    JSON.parse(factsBytes.toString("utf8")),
  );
  const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  result.provenance = { sourceSha256: sha256(sourceBytes), factsSha256: sha256(factsBytes) };
  const release = JSON.parse(await readFile(releasePath, "utf8"));
  assert.equal(release.revision, result.revision, "PDF release revision is stale");
  assert.equal(
    release.sourceHash,
    result.provenance.sourceSha256,
    "PDF source differs from web source",
  );
  assert.equal(release.factsHash, result.provenance.factsSha256, "PDF facts differ from web facts");
  assert.equal(release.review?.visualQA, true, "PDF release needs visual review");
  result.provenance.pdfSha256 = Object.fromEntries(
    ["en", "es"].map((locale) => {
      const hash = release.files[`gonzalo-martin-perez-ai-engineer-${locale}.pdf`];
      assert.match(hash, /^[a-f0-9]{64}$/, "Missing reviewed PDF hash");
      return [locale, hash];
    }),
  );
  const output = new URL("../content/cv-public.json", import.meta.url);
  if (checkOnly) {
    assert.deepEqual(
      JSON.parse(await readFile(output, "utf8")),
      result,
      "Public CV projection is stale",
    );
    for (const locale of ["en", "es"]) {
      const pdf = new URL(
        `../public/gonzalo-martin-perez-ai-engineer-${locale}.pdf`,
        import.meta.url,
      );
      assert.equal(sha256(await readFile(pdf)), result.provenance.pdfSha256[locale]);
    }
    console.log(`Public CV and PDFs match reviewed career revision ${result.revision}.`);
  } else {
    await writeFile(output, `${JSON.stringify(result, null, 2)}\n`);
    console.log(
      `Exported bilingual public CV revision ${result.revision}; private fields excluded.`,
    );
  }
}
