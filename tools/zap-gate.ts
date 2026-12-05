import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const highRisk = "3";

/** Returns the distinct names of High-risk alerts in a ZAP JSON report. */
// ZAP JSON is untrusted input validated at runtime, so it is deliberately loosely typed.
// biome-ignore lint/suspicious/noExplicitAny: untrusted JSON validated at runtime
type ZapReport = any;

export function highAlerts(report: ZapReport): string[] {
  if (!report || !Array.isArray(report.site)) throw new Error("Not a ZAP JSON report");
  const names = new Set<string>();
  for (const site of report.site) {
    for (const alert of site.alerts ?? []) {
      if (String(alert.riskcode) === highRisk) names.add(String(alert.name ?? alert.alert));
    }
  }
  return [...names].sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file] = process.argv.slice(2);
  if (!file) throw new Error("Usage: node tools/zap-gate.ts <report_json.json>");
  const alerts = highAlerts(JSON.parse(readFileSync(file, "utf8")));
  if (alerts.length) {
    console.error(`ZAP reported ${alerts.length} high-risk alert(s): ${alerts.join("; ")}`);
    process.exit(1);
  }
  console.log("ZAP baseline reported 0 high-risk alerts.");
}
