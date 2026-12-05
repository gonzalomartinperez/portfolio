import assert from "node:assert/strict";
import { test } from "vitest";
import nextConfig from "../../next.config.mjs";
import {
  expectedCspDirectives,
  expectedSecurityHeaders,
  parseCsp,
  securityHeaderSubset,
} from "../helpers/security-headers.ts";

const rules = await nextConfig.headers?.();
const global = (rules ?? []).find((rule: { source: string }) => rule.source === "/:path*");
const headers: Array<{ key: string; value: string }> = global?.headers ?? [];

test("next.config ships exactly the reviewed security header set on every path", () => {
  assert.ok(global, "no catch-all header rule");
  const subset = securityHeaderSubset(headers.map(({ key, value }) => [key, value]));
  assert.deepEqual(subset, expectedSecurityHeaders);
  // Every catch-all header is either a snapshot entry or the CSP: nothing ships unreviewed.
  const names = headers.map(({ key }) => key.toLowerCase()).sort();
  assert.deepEqual(
    names,
    [...Object.keys(expectedSecurityHeaders), "content-security-policy"].sort(),
  );
});

test("the content security policy matches the reviewed directive map", () => {
  const csp = headers.find(({ key }) => key === "Content-Security-Policy")?.value ?? "";
  assert.deepEqual(parseCsp(csp), expectedCspDirectives);
});

test("parseCsp sorts directives and keeps valueless ones", () => {
  assert.deepEqual(parseCsp("b 'self' x; a; upgrade-insecure-requests"), {
    a: [],
    b: ["'self'", "x"],
    "upgrade-insecure-requests": [],
  });
});

test("parseCsp rejects duplicate directives, which browsers resolve to the first", () => {
  assert.throws(
    () => parseCsp("object-src *; object-src 'none'"),
    /Duplicate CSP directive: object-src/,
  );
  assert.throws(() => parseCsp("Base-URI 'self'; base-uri *"), /Duplicate CSP directive: base-uri/);
});

test("the framework does not advertise itself", () => {
  assert.equal(nextConfig.poweredByHeader, false);
});
