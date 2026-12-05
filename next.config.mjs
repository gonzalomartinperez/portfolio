// @ts-check

import { resumeFilenames, resumeFiles } from "./config/site.ts";
import { solarTextureCacheRules } from "./config/solar-textures.ts";
import { AssistantBudgetPlugin } from "./tools/assistant-budget-plugin.ts";
import { resolveBuildInfo } from "./tools/build-info.ts";
import { BundleAttributionPlugin } from "./tools/bundle-attribution-plugin.ts";
import { SceneBudgetPlugin } from "./tools/scene-budget-plugin.mjs";

/**
 * Response headers.
 *
 * `script-src` and `default-src` are deliberately absent. Next.js emits inline scripts for the
 * hydration payload, and this site is statically prerendered, so the documented nonce approach
 * would force every route to render per request. Restricting what a page can be framed in,
 * where forms can post, and what a rewritten `<base>` could do is available without that
 * tradeoff, so those directives ship and the script policy does not.
 *
 * Verified against production on 2026-09-12: the host sent none of these, leaving the site
 * without HSTS, without clickjacking protection and without MIME-sniffing protection.
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: [
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "upgrade-insecure-requests",
    ].join("; "),
  },
  // Two years, subdomains included. `preload` is deliberately omitted: submitting to the
  // preload list is effectively irreversible and is the domain owner's decision, not a build's.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: ["camera=()", "microphone=()", "geolocation=()", "payment=()", "usb=()"].join(", "),
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Config is evaluated by several build processes; pin one timestamp for all of them.
const requestedBuiltAt = process.env.BUILD_INFO_BUILT_AT ?? "";
const builtAt = Number.isNaN(Date.parse(requestedBuiltAt))
  ? new Date().toISOString()
  : requestedBuiltAt;
process.env.BUILD_INFO_BUILT_AT = builtAt;
const buildInfo = resolveBuildInfo({ now: new Date(builtAt) });

/** @type {import("next").NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  env: {
    BUILD_INFO_SHA: buildInfo.sha,
    BUILD_INFO_BUILT_AT: buildInfo.builtAt,
    BUILD_INFO_VERSION: buildInfo.version,
  },
  webpack(config, { dev, isServer }) {
    if (!dev && !isServer)
      config.plugins.push(new SceneBudgetPlugin(), new AssistantBudgetPlugin());
    if (!dev && !isServer && process.env.BUNDLE_ATTRIBUTION === "1")
      config.plugins.push(new BundleAttributionPlugin());
    return config;
  },
  async redirects() {
    // CVs sent before the 2026-10-24 rename link to these paths.
    return Object.entries(resumeFiles).map(([locale, destination]) => ({
      source: `/gonzalo-martin-perez-ai-software-engineer-${locale}.pdf`,
      destination,
      permanent: true,
    }));
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...solarTextureCacheRules,
      ...Object.entries(resumeFiles).map(([locale, source]) => ({
        source,
        headers: [
          {
            key: "Content-Disposition",
            value: `inline; filename="${resumeFilenames[/** @type {keyof typeof resumeFilenames} */ (locale)]}"`,
          },
        ],
      })),
    ];
  },
};

export default nextConfig;
