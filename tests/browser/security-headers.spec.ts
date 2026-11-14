import { expect, test } from "@playwright/test";
import {
  expectedCspDirectives,
  expectedSecurityHeaders,
  parseCsp,
  securityHeaderSubset,
} from "../helpers/security-headers.ts";

// Header behavior does not depend on the viewport; run it once.
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(!browserName || testInfo.project.name !== "desktop", "Headers do not vary by viewport");
});

const responses = [
  { label: "English home", path: "/", status: 200 },
  { label: "Spanish home", path: "/es", status: 200 },
  { label: "static asset", path: "/technology-illustrations.svg", status: 200 },
  { label: "robots", path: "/robots.txt", status: 200 },
  { label: "sitemap", path: "/sitemap.xml", status: 200 },
  { label: "English 404", path: "/this-page-does-not-exist", status: 404 },
  { label: "Spanish 404", path: "/es/this-page-does-not-exist", status: 404 },
];

for (const { label, path, status } of responses) {
  test(`${label} ships the exact security header snapshot`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(status);
    const headers = response.headers();
    expect(securityHeaderSubset(Object.entries(headers))).toEqual(expectedSecurityHeaders);
    expect(parseCsp(headers["content-security-policy"] ?? "")).toEqual(expectedCspDirectives);
    expect(headers["x-powered-by"]).toBeUndefined();
  });
}
