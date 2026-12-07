import assert from "node:assert/strict";
import { afterAll, beforeAll, test } from "vitest";
import { localTestOrigin, startTestServer } from "../../tools/test-server.ts";

/**
 * Integration tests over the production server.
 *
 * They assert on what actually ships rather than on component internals: the same HTML a
 * recruiter, a crawler and a screen reader receive. Requires `npm run build` first.
 */

const port = process.env.RENDERED_TEST_PORT ?? "3140";
const origin = localTestOrigin(process.env.SITE_TEST_ORIGIN ?? `http://127.0.0.1:${port}`);

const routes = [
  "/",
  "/about",
  "/work",
  "/work/filomena",
  "/stack",
  "/education",
  "/contact",
  "/cv",
  "/es",
  "/es/about",
  "/es/work",
  "/es/work/filomena",
  "/es/stack",
  "/es/education",
  "/es/contact",
  "/es/cv",
];

let server: Awaited<ReturnType<typeof startTestServer>> | undefined;
const pages = new Map<string, Awaited<ReturnType<typeof get>>>();

const get = async (path: string) => {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(15_000) });
  return { status: response.status, headers: response.headers, body: await response.text() };
};

function pageFor(route: string) {
  const page = pages.get(route);
  assert.ok(page, route);
  return page;
}

beforeAll(async () => {
  if (!process.env.SITE_TEST_ORIGIN) server = await startTestServer(port);
  for (const route of routes) pages.set(route, await get(route));
});

afterAll(async () => {
  await server?.stop();
});

test("every route returns HTML", () => {
  for (const [route, page] of pages) {
    assert.equal(page.status, 200, `${route} returned ${page.status}`);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/, route);
  }
});

test("rendered privacy states follow the independent build gates", () => {
  for (const [route, page] of pages) {
    const analytics = process.env.ANALYTICS_ENABLED === "true" ? "enabled" : "disabled";
    const assistant = process.env.ASSISTANT_ENABLED === "true" ? "enabled" : "disabled";
    assert.match(page.body, new RegExp(`data-privacy-analytics="${analytics}"`), route);
    assert.match(page.body, new RegExp(`data-privacy-assistant="${assistant}"`), route);
    assert.match(page.body, /data-privacy-disclosure/, route);
    if (analytics === "disabled")
      assert.doesNotMatch(page.body, /\/api\/v1\/analytics\/events/, route);
  }
});

test("build-info.json identifies the build and exposes nothing else", async () => {
  const response = await get("/build-info.json");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  const info = JSON.parse(response.body);
  assert.deepEqual(Object.keys(info).sort(), ["builtAt", "sha", "version"]);
  assert.match(info.sha, /^(?:[0-9a-f]{40}|unknown)$/);
  assert.ok(!Number.isNaN(Date.parse(info.builtAt)));
  assert.match(info.version, /^\d+\.\d+\.\d+/);
});

test("an unknown path returns 404 with the site shell", async () => {
  const missing = await get("/definitely-not-a-page");
  assert.equal(missing.status, 404);
  assert.match(missing.body, /<main[\s>]/);
});

test("each page declares exactly one h1", () => {
  for (const [route, page] of pages) {
    const h1s = page.body.match(/<h1[\s>]/g) ?? [];
    assert.equal(h1s.length, 1, `${route} has ${h1s.length} h1 elements`);
  }
});

test("each page marks the language of its own content", () => {
  // Both languages share one root layout so a switch stays a client-side navigation, which
  // means `<html lang>` is the default locale in the server HTML. Spanish routes therefore
  // have to mark their own subtree, which is what assistive technology reads.
  for (const [route, page] of pages) {
    assert.match(page.body, /<html[^>]*lang="en"/, `${route}: root language`);
    if (route.startsWith("/es")) {
      assert.match(page.body, /lang="es"/, `${route}: Spanish content is not marked`);
    }
  }
});

test("each page advertises both languages and a canonical URL", () => {
  for (const [route, page] of pages) {
    assert.match(page.body, /rel="canonical"/, `${route} canonical`);
    for (const lang of ["en", "es", "x-default"]) {
      // React serialises the prop as hrefLang; HTML attribute names are case-insensitive.
      assert.match(
        page.body,
        new RegExp(`hreflang="${lang}"`, "i"),
        `${route} is missing the ${lang} alternate`,
      );
    }
  }
});

test("each page exposes landmarks and a skip link", () => {
  for (const [route, page] of pages) {
    assert.match(page.body, /<main[^>]*id="main"/, `${route} main landmark`);
    // Home carries the single "Skip to projects" link; every other page skips to the main landmark.
    const target = route === "/" || route === "/es" ? "projects" : "main";
    assert.match(
      page.body,
      new RegExp(`class="skip-link"[^>]*href="#${target}"`),
      `${route} skip link`,
    );
    if (target === "projects") assert.match(page.body, /id="projects"/, `${route} projects target`);
    assert.match(page.body, /<header/, `${route} header`);
    assert.match(page.body, /<footer/, `${route} footer`);
  }
});

test("the decorative hero still is hidden from assistive technology", () => {
  const home = pageFor("/").body;
  assert.match(home, /<svg[^>]*aria-hidden="true"/, "the still must be aria-hidden");
  assert.ok(!/<svg[^>]*tabindex/.test(home), "the still must not be focusable");
});

test("content renders without JavaScript", () => {
  // The server HTML alone must carry the positioning, the actions and the evidence links.
  const home = pageFor("/").body;
  assert.match(home, /Gonzalo Martin Perez/);
  assert.match(home, /AI Engineer \| Software Engineer \| Product Engineer/);
  assert.match(home, /href="\/work"/);
  assert.match(home, /href="\/contact"/);
  assert.match(pageFor("/work/filomena").body, /github\.com\/gonzalomartinperez\/filomena/);
});

test("structured data is valid and describes the right person", () => {
  const match = pageFor("/").body.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  );
  assert.ok(match, "no JSON-LD found");
  const data = JSON.parse(match[1]);
  assert.equal(data["@type"], "ProfilePage");
  assert.equal(data.mainEntity["@type"], "Person");
  assert.equal(data.mainEntity.name, "Gonzalo Martin Perez");
  assert.ok(Array.isArray(data.mainEntity.sameAs) && data.mainEntity.sameAs.length >= 2);
});

test("no rendered page leaks private data", () => {
  const digits = ["2984", "686913"];
  for (const [route, page] of pages) {
    assert.ok(
      !digits.every((fragment) => page.body.includes(fragment)),
      `${route} exposes the private phone number`,
    );
    assert.ok(!page.body.includes("career-ops"), `${route} references the private repository`);
    assert.ok(!/[A-Z]:\\\\?Users/.test(page.body), `${route} leaks a local filesystem path`);
    assert.ok(!page.body.includes("compensacion"), `${route} references compensation sources`);
  }
});

test("no page advertises a placeholder or unfinished section", () => {
  for (const [route, page] of pages) {
    assert.ok(!/lorem ipsum/i.test(page.body), `${route} contains placeholder text`);
    assert.ok(!/coming soon|próximamente/i.test(page.body), `${route} advertises unfinished work`);
    assert.ok(!/\bTODO\b/.test(page.body), `${route} contains a TODO`);
  }
});

test("the portfolio has no public Notion or Reactive Resume dependency", () => {
  for (const [route, page] of pages) {
    assert(
      !/href="[^"]*(?:notion\.(?:site|so|com)|rxresu\.me|reactive-resume)/i.test(page.body),
      route,
    );
  }
});

test("sitemap lists both languages and robots points at it", async () => {
  const sitemap = await get("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  for (const route of routes) {
    assert.ok(
      sitemap.body.includes(`https://gonzalomartinperez.com${route === "/" ? "/" : route}`),
      `sitemap is missing ${route}`,
    );
  }
  const robots = await get("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.body, /Sitemap: https:\/\/gonzalomartinperez\.com\/sitemap\.xml/);
  assert.match(robots.body, /Allow: \//);
});

test("published documents and assets are reachable", async () => {
  for (const asset of [
    "/gonzalo-martin-perez-ai-engineer-en.pdf",
    "/gonzalo-martin-perez-ai-engineer-es.pdf",
    "/icon.png",
  ]) {
    const response = await fetch(origin + asset, { signal: AbortSignal.timeout(15_000) });
    assert.equal(response.status, 200, `${asset} returned ${response.status}`);
  }
});

test("CV links and PDF responses use the approved bilingual filenames", async () => {
  for (const locale of ["en", "es"] as const) {
    const filename = {
      en: "Gonzalo-Martin-Perez-AI-Engineer-Resume.pdf",
      es: "Gonzalo-Martin-Perez-AI-Engineer-CV.pdf",
    }[locale];
    const prefix = locale === "es" ? "/es" : "";
    assert.ok(pageFor(`${prefix}/cv`).body.includes(`download="${filename}"`));
    for (const contactPrefix of ["", "/es"]) {
      assert.ok(pageFor(`${contactPrefix}/contact`).body.includes(`download="${filename}"`));
    }
    const response = await fetch(`${origin}/gonzalo-martin-perez-ai-engineer-${locale}.pdf`);
    assert.equal(response.headers.get("content-disposition"), `inline; filename="${filename}"`);
  }
});

test("security headers are present on every route", () => {
  // Production was verified to send none of these before they were added here, so the check
  // exists to stop them regressing silently.
  const required = {
    "strict-transport-security": /max-age=\d{7,}/,
    "x-content-type-options": /nosniff/,
    "x-frame-options": /DENY/i,
    "referrer-policy": /strict-origin-when-cross-origin/,
    "permissions-policy": /camera=\(\)/,
    "content-security-policy": /frame-ancestors 'none'/,
  };
  for (const [route, page] of pages) {
    for (const [header, pattern] of Object.entries(required)) {
      const value = page.headers.get(header);
      assert.ok(value, `${route} is missing ${header}`);
      assert.match(value, pattern, `${route}: ${header} is ${value}`);
    }
  }
});

test("content-addressed solar maps are immutable; other hashes revalidate", async () => {
  const head = async (path: string) =>
    (await fetch(origin + path, { method: "HEAD", signal: AbortSignal.timeout(15_000) })).headers;
  const urls = new Set<string>(
    pageFor("/").body.match(/\/images\/solar-system\/[a-z0-9-]+\.webp\?v=[0-9a-f]{16}\b/g) ?? [],
  );
  assert.ok(urls.size > 0, "the static solar scene references no hashed maps");
  for (const url of urls) {
    const cache = (await head(url)).get("cache-control");
    assert.equal(cache, "public, max-age=31536000, immutable", url);
    // A hash this build does not serve, such as the next release's, must not pin these bytes.
    const stale = url.replace(/v=[0-9a-f]{16}/, `v=${"0".repeat(16)}`);
    assert.doesNotMatch((await head(stale)).get("cache-control") ?? "", /immutable/, stale);
    const unversioned = url.replace(/\?.*$/, "");
    assert.doesNotMatch((await head(unversioned)).get("cache-control") ?? "", /immutable/);
  }
  const manifest = (await head("/images/solar-system/manifest.json")).get("cache-control");
  assert.doesNotMatch(manifest ?? "", /immutable/);
});

test("every route opts out of automatic phone, date and address links", () => {
  for (const [route, { body }] of pages) {
    const detection = body.match(/<meta name="format-detection" content="([^"]+)"\/>/);
    assert.ok(detection, `${route} is missing format detection metadata`);
    for (const type of ["telephone", "date", "address", "email", "url"]) {
      assert.ok(detection[1].split(/,\s*/).includes(`${type}=no`), `${route}: ${type}`);
    }
  }
});

test("the server does not advertise its framework", () => {
  for (const [route, page] of pages) {
    assert.equal(page.headers.get("x-powered-by"), null, `${route} sends x-powered-by`);
  }
});

test("switching language keeps you on the same page", () => {
  // The Spanish work page must link back to the English one and vice versa.
  assert.match(pageFor("/work").body, /href="\/es\/work"/);
  assert.match(pageFor("/es/work").body, /href="\/work"/);
});

test("internal context links resolve to rendered anchors", () => {
  for (const [route, page] of pages) {
    for (const match of page.body.matchAll(/href="([^"]+)"/g)) {
      const url = new URL(
        match[1].replaceAll("&amp;", "&"),
        `https://gonzalomartinperez.com${route}`,
      );
      if (url.hostname !== "gonzalomartinperez.com" || !url.hash) continue;
      const target = pages.get(url.pathname.replace(/\/$/, "") || "/");
      if (!target) continue;
      const id = decodeURIComponent(url.hash.slice(1));
      assert(
        target.body.includes(`id="${id}"`),
        `${route} links to missing anchor ${url.pathname}#${id}`,
      );
    }
  }
});
