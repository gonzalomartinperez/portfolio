"use client";

import dynamic from "next/dynamic";

// The measurement code is lazy so a build with analytics disabled ships none of it: the root
// layout only renders this host when ANALYTICS_ENABLED is true.
const Host = dynamic(
  () => import("./adapters/analytics-host").then((module) => module.AnalyticsHost),
  { ssr: false },
);

export function AnalyticsHost({ endpoint }: { endpoint: string }) {
  return <Host endpoint={endpoint} />;
}
