import { defineConfig, devices } from "@playwright/test";
import { loadQuarantine, quarantinePattern } from "./tools/quarantine.ts";

const port = Number(process.env.BROWSER_TEST_PORT ?? 3160);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid browser test port");
const externalOrigin = process.env.SITE_TEST_ORIGIN;
if (externalOrigin && !/^https?:\/\/(?:127\.0\.0\.1|localhost):\d{4,5}$/.test(externalOrigin)) {
  throw new Error("Browser tests require a loopback production server");
}

// Pixel baselines are valid only from the pinned container, so the project is registered
// only in CI or with VISUAL=1; a plain local `npx playwright test` never writes PNGs.
const visualProject = {
  // Pixel baselines exist only for the pinned container; the CI job regenerates them.
  name: "visual",
  testMatch: "visual.spec.ts",
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  },
};
const includeVisual = Boolean(process.env.CI) || process.env.VISUAL === "1";

// BROWSER_LANE=pr selects the pull-request lane: only tests tagged @journey, on
// Chromium and iPhone WebKit. Any other value keeps the full matrix.
const journeys = /@journey/;
const pullRequestLane = process.env.BROWSER_LANE === "pr";

// Project-level testIgnore replaces the top-level one, so lane-specific specs are listed per project.
const lanePrivateSpecs = ["**/gpu-proxy.spec.ts", "**/fluidity.spec.ts"];

const journeyProjects = [
  {
    name: "desktop",
    testIgnore: ["visual.spec.ts", ...lanePrivateSpecs],
    ...(pullRequestLane ? { grep: journeys } : {}),
    use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } },
  },
  {
    name: "iphone-webkit",
    testIgnore: ["visual.spec.ts", ...lanePrivateSpecs],
    grep: journeys,
    use: { ...devices["iPhone 15"] },
  },
];

const fullMatrixProjects = [
  {
    name: "mobile",
    testIgnore: ["visual.spec.ts", ...lanePrivateSpecs],
    use: { ...devices["Pixel 7"] },
  },
  {
    name: "assistant-firefox",
    testMatch: "assistant.spec.ts",
    use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 1000 } },
  },
  {
    name: "assistant-webkit",
    testMatch: "assistant.spec.ts",
    use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 1000 } },
  },
  {
    name: "analytics-firefox",
    testMatch: "analytics-interactions.spec.ts",
    use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 1000 } },
  },
  {
    name: "analytics-webkit",
    testMatch: "analytics-interactions.spec.ts",
    use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 1000 } },
  },
];

// tests/quarantine.json lists flaky tests: required lanes exclude them, and the non-blocking
// nightly quarantine job (QUARANTINE_LANE=1) runs only them.
const quarantined = quarantinePattern(loadQuarantine());
const quarantineLane = process.env.QUARANTINE_LANE === "1";

export default defineConfig({
  testDir: "./tests/browser",
  testIgnore: lanePrivateSpecs,
  ...(quarantined ? (quarantineLane ? { grep: quarantined } : { grepInvert: quarantined }) : {}),
  outputDir: ".artifacts/playwright/results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  failOnFlakyTests: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI
    ? [
        ["list"],
        ["html", { outputFolder: ".artifacts/playwright/report", open: "never" }],
        ["json", { outputFile: ".artifacts/playwright/timing-report.json" }],
      ]
    : [["list"], ["html", { outputFolder: ".artifacts/playwright/report", open: "never" }]],
  use: {
    ignoreHTTPSErrors: true,
    baseURL: externalOrigin ?? `https://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: pullRequestLane
    ? journeyProjects
    : [
        journeyProjects[0],
        ...fullMatrixProjects,
        ...(includeVisual ? [visualProject] : []),
        journeyProjects[1],
      ],
  webServer: externalOrigin
    ? undefined
    : {
        command: "node tools/browser-test-server.ts",
        url: `https://127.0.0.1:${port}`,
        ignoreHTTPSErrors: true,
        reuseExistingServer: false,
        gracefulShutdown: { signal: "SIGTERM", timeout: 7000 },
        timeout: 45_000,
      },
});
