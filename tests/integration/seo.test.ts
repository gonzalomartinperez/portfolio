import assert from "node:assert/strict";
import { afterAll, beforeAll, test } from "vitest";
import { htmlLang, type Locale, localePath, locales } from "../../config/locales.ts";
import { siteRoutes } from "../../config/routes.ts";
import { siteUrl } from "../../config/site.ts";
import { localTestOrigin, startTestServer } from "../../tools/test-server.mjs";

/**
 * Search and structured-data contract over the production server (PF-M2-13).
 *
 * Complements rendered.test.ts: that file checks that a canonical link, both languages and a
 * Person exist; this one validates their values (absolute URLs, reciprocal hreflang sets, the
 * Person schema fields, a sitemap that matches the route table exactly). Requires `npm run build`.
 */

const port = process.env.SEO_TEST_PORT ?? "3141";
const origin = localTestOrigin(process.env.SITE_TEST_ORIGIN ?? `http://127.0.0.1:${port}`);

const publicPaths = siteRoutes.flatMap(({ path }) =>
  locales.map((locale) => ({ locale, route: localePath(locale, path) })),
);
const absolute = (route: string) => new URL(route, siteUrl).href;
/**
 * The root canonical and alternates render without the trailing slash (`https://host`) while the
 * sitemap lists `https://host/`; both name the same URL, so tag values compare after parsing.
 */
const sameUrl = (actual: string | undefined, route: string) =>
  actual !== undefined && new URL(actual).href === absolute(route);

let server: Awaited<ReturnType<typeof startTestServer>> | undefined;
const bodies = new Map<string, string>();

const get = async (path: string) => {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(15_000) });
  return { status: response.status, body: await response.text() };
};

beforeAll(async () => {
  if (!process.env.SITE_TEST_ORIGIN) server = await startTestServer(port);
  for (const { route } of publicPaths) bodies.set(route, (await get(route)).body);
});

afterAll(async () => {
  await server?.stop();
});

const attribute = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];

function linkTags(body: string) {
  return [...body.matchAll(/<link\s[^>]*>/gi)].map((match) => match[0]);
}

function canonicalOf(body: string): string | undefined {
  const tags = linkTags(body).filter((tag) => attribute(tag, "rel") === "canonical");
  assert.equal(tags.length, 1, "exactly one canonical link");
  return attribute(tags[0], "href");
}

function alternatesOf(body: string): Record<string, string> {
  const entries = linkTags(body)
    .filter((tag) => attribute(tag, "rel") === "alternate" && attribute(tag, "hreflang"))
    .map((tag) => [attribute(tag, "hreflang") as string, attribute(tag, "href") as string]);
  const result = Object.fromEntries(entries);
  assert.equal(Object.keys(result).length, entries.length, "duplicate hreflang values");
  return result;
}

type JsonObject = Record<string, unknown>;

function jsonLdOf(body: string): JsonObject[] {
  return [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (match) => JSON.parse(match[1]) as JsonObject,
  );
}

const isHttpsUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

/** Required Person fields (name, url, sameAs, jobTitle...) as a minimal hand-written schema. */
function personProblems(person: JsonObject): string[] {
  const problems: string[] = [];
  for (const field of ["name", "jobTitle", "description"]) {
    if (typeof person[field] !== "string" || !(person[field] as string).trim()) {
      problems.push(`${field} must be a non-empty string`);
    }
  }
  if (!isHttpsUrl(person.url)) problems.push("url must be an absolute https URL");
  const sameAs = person.sameAs;
  if (!Array.isArray(sameAs) || sameAs.length < 2 || !sameAs.every(isHttpsUrl)) {
    problems.push("sameAs must list at least two absolute https URLs");
  } else if (new Set(sameAs).size !== sameAs.length) {
    problems.push("sameAs must not repeat a URL");
  }
  return problems;
}

test("the Person schema validator rejects a broken Person", () => {
  const valid = {
    name: "A",
    jobTitle: "B",
    description: "C",
    url: "https://example.com",
    sameAs: ["https://a.example", "https://b.example"],
  };
  assert.deepEqual(personProblems(valid), []);
  assert.equal(personProblems({ ...valid, url: "/relative" }).length, 1);
  assert.equal(personProblems({ ...valid, sameAs: ["https://a.example"] }).length, 1);
  assert.equal(personProblems({ ...valid, jobTitle: " " }).length, 1);
});

test("every page carries valid JSON-LD with a complete Person", () => {
  for (const [route, body] of bodies) {
    const blocks = jsonLdOf(body);
    assert.ok(blocks.length >= 1, `${route}: no JSON-LD`);
    for (const block of blocks) {
      assert.equal(block["@context"], "https://schema.org", `${route}: @context`);
      assert.equal(typeof block["@type"], "string", `${route}: @type`);
    }
    const profile = blocks.find((block) => block["@type"] === "ProfilePage");
    assert.ok(profile, `${route}: ProfilePage JSON-LD`);
    const person = profile.mainEntity as JsonObject;
    assert.equal(person["@type"], "Person", `${route}: mainEntity type`);
    assert.deepEqual(personProblems(person), [], `${route}: Person`);
    assert.equal(person.url, siteUrl, `${route}: Person url is the site root`);
  }
});

test("the sitemap lists every public route in both languages, canonical and absolute", async () => {
  const sitemap = await get("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  const listed = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.equal(new Set(listed).size, listed.length, "sitemap repeats a URL");
  const expected = publicPaths.map(({ route }) => absolute(route));
  assert.deepEqual([...listed].sort(), [...expected].sort());
  for (const url of listed) assert.ok(isHttpsUrl(url), `${url} is not absolute https`);
  for (const lang of Object.values(htmlLang)) {
    assert.ok(sitemap.body.includes(`hreflang="${lang}"`), `sitemap lacks ${lang} alternates`);
  }
});

test("robots.txt allows crawling and points at the sitemap", async () => {
  const robots = await get("/robots.txt");
  assert.equal(robots.status, 200);
  const lines = robots.body.split(/\r?\n/).map((line) => line.trim());
  assert.ok(lines.includes("User-Agent: *"));
  assert.ok(lines.includes("Allow: /"));
  assert.ok(!lines.includes("Disallow: /"), "robots.txt blocks the whole site");
  assert.ok(lines.includes(`Sitemap: ${siteUrl}/sitemap.xml`));
});

test("every page has an absolute self-referencing canonical", () => {
  for (const { route } of publicPaths) {
    const body = bodies.get(route) as string;
    assert.ok(sameUrl(canonicalOf(body), route), `${route}: canonical is ${canonicalOf(body)}`);
  }
});

test("hreflang alternates are complete, absolute and reciprocal", () => {
  const byLocale = (locale: Locale, route: string) => {
    const path = siteRoutes.find(({ path }) => localePath(locale, path) === route)?.path;
    assert.ok(path, `${route} is not a known route`);
    return path;
  };
  for (const { locale, route } of publicPaths) {
    const alternates = alternatesOf(bodies.get(route) as string);
    const path = byLocale(locale, route);
    assert.deepEqual(
      Object.keys(alternates).sort(),
      ["en", "es", "x-default"],
      `${route}: hreflang set`,
    );
    for (const option of locales) {
      assert.ok(
        sameUrl(alternates[htmlLang[option]], localePath(option, path)),
        `${route}: ${option} alternate is ${alternates[htmlLang[option]]}`,
      );
    }
    assert.ok(sameUrl(alternates["x-default"], localePath("en", path)), `${route}: x-default`);
    // Reciprocity: each alternate page declares the identical set.
    for (const target of Object.values(alternates)) {
      const targetRoute = new URL(target).pathname;
      const targetBody = bodies.get(targetRoute);
      assert.ok(targetBody, `${route}: alternate ${target} is not a public page`);
      assert.deepEqual(alternatesOf(targetBody), alternates, `${targetRoute} is not reciprocal`);
    }
  }
});
