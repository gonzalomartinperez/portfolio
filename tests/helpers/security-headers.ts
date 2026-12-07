/**
 * The exact security response headers every route must ship. `next.config.mjs` defines them;
 * this is the reviewed snapshot, so a header change must edit both places in one diff.
 * Consumed by the unit test (config) and the browser spec (live responses).
 */
export const expectedSecurityHeaders: Record<string, string> = {
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

/** Content-Security-Policy as a directive map; `script-src` and `default-src` are deliberate gaps. The per-route
 * Report-Only `script-src` is added after the build by `tools/csp-report-only.ts`. */
export const expectedCspDirectives: Record<string, string[]> = {
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
  "object-src": ["'none'"],
  "upgrade-insecure-requests": [],
};

/** Parses a CSP header into a directive map with directives sorted by name. */
export function parseCsp(policy: string): Record<string, string[]> {
  const entries = policy
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): [string, string[]] => {
      const [name, ...values] = part.split(/\s+/);
      return [name.toLowerCase(), values];
    });
  // Browsers honour the first of a repeated directive, so a duplicate can hide a weaker policy.
  const names = entries.map(([name]) => name);
  const duplicate = names.find((name, index) => names.indexOf(name) !== index);
  if (duplicate) throw new Error(`Duplicate CSP directive: ${duplicate}`);
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export function securityHeaderSubset(headers: Iterable<[string, string]>): Record<string, string> {
  const wanted = new Set(Object.keys(expectedSecurityHeaders));
  return Object.fromEntries(
    [...headers]
      .map(([key, value]): [string, string] => [key.toLowerCase(), value])
      .filter(([key]) => wanted.has(key))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}
